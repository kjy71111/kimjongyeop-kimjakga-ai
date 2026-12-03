import { fields1 } from './fields1'
import { fields2 } from './fields2'
import { fields3 } from './fields3'
import { fieldsLaw } from './fieldsLaw'
import { fieldsWork } from './fieldsWork'
import type { FieldDef, FieldGroupId } from '../types'

// 'custom'(직접 적기)이 맨 끝에 있어야 getField의 기본값이 된다(fields3 마지막).
export const FIELDS: FieldDef[] = [...fieldsLaw, ...fieldsWork, ...fields1, ...fields2, ...fields3]

export function getField(id: string): FieldDef {
  return FIELDS.find((f) => f.id === id) ?? FIELDS[FIELDS.length - 1]
}

export interface FieldGroup {
  id: FieldGroupId
  label: string
  emoji: string
  ids: string[]
}

/** 1단계 분야 탭. 여기 없는 분야는 '삶'으로 들어간다. */
export const FIELD_GROUPS: FieldGroup[] = [
  { id: 'law', label: '법률', emoji: '⚖️', ids: fieldsLaw.map((f) => f.id) },
  { id: 'ai', label: 'AI·일', emoji: '🤖', ids: ['ai-automation', 'ai-writing', 'branding', 'productivity', 'expert'] },
  { id: 'money', label: '돈·커리어', emoji: '💰', ids: ['money-making', 'money-mgmt', 'realestate', 'invest-study', 'career', 'entrepreneur'] },
  { id: 'life', label: '삶', emoji: '🌱', ids: [] },
]

export function groupOf(fieldId: string): FieldGroupId {
  return FIELD_GROUPS.find((g) => g.ids.includes(fieldId))?.id ?? 'life'
}

export function fieldsOfGroup(id: FieldGroupId): FieldDef[] {
  const g = FIELD_GROUPS.find((x) => x.id === id)
  if (!g) return []
  if (id === 'life') return FIELDS.filter((f) => groupOf(f.id) === 'life')
  return g.ids.map((fid) => FIELDS.find((f) => f.id === fid)).filter((f): f is FieldDef => !!f)
}

export function isLegalField(fieldId: string): boolean {
  return !!getField(fieldId).legal
}

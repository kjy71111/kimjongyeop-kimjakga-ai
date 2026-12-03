import { fieldsGeneral } from './fieldsGeneral'
import { fieldsLaw } from './fieldsLaw'
import { fieldsWork } from './fieldsWork'
import { fieldsProperty } from './fieldsProperty'
import { fieldsBiz } from './fieldsBiz'
import { fieldsEdu } from './fieldsEdu'
import type { FieldDef, FieldGroupId } from '../types'

// 'custom'(직접 적기)이 맨 끝에 있어야 getField의 기본값이 된다(fieldsGeneral 마지막).
export const FIELDS: FieldDef[] = [...fieldsLaw, ...fieldsWork, ...fieldsProperty, ...fieldsBiz, ...fieldsEdu, ...fieldsGeneral]

/** 라운드 3에서 합친 예전 분야 id → 새 id (예전에 저장된 책을 그대로 열기 위해) */
export const FIELD_ALIASES: Record<string, string> = {
  expert: 'productivity',
  entrepreneur: 'money-making',
  purpose: 'growth',
  education: 'parenting',
  survival: 'hobby',
}

export function resolveFieldId(id: string): string {
  return FIELD_ALIASES[id] ?? id
}

export function getField(id: string): FieldDef {
  const rid = resolveFieldId(id)
  return FIELDS.find((f) => f.id === rid) ?? FIELDS[FIELDS.length - 1]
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
  { id: 'ai', label: 'AI·일', emoji: '🤖', ids: ['ai-automation', 'ai-writing', 'branding', 'productivity'] },
  { id: 'money', label: '돈·커리어', emoji: '💰', ids: ['money-making', 'money-mgmt', 'realestate', 'invest-study', 'career'] },
  { id: 'property', label: '부동산·세무·노무', emoji: '🏠', ids: fieldsProperty.map((f) => f.id) },
  { id: 'biz', label: '창업·마케팅·콘텐츠', emoji: '🚀', ids: fieldsBiz.map((f) => f.id) },
  { id: 'edu', label: '교육·학습·시험', emoji: '🎓', ids: fieldsEdu.map((f) => f.id) },
  { id: 'life', label: '삶', emoji: '🌱', ids: [] },
]

export function groupOf(fieldId: string): FieldGroupId {
  const rid = resolveFieldId(fieldId)
  return FIELD_GROUPS.find((g) => g.ids.includes(rid))?.id ?? 'life'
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

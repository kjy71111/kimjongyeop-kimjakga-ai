import { fields1 } from './fields1'
import { fields2 } from './fields2'
import { fields3 } from './fields3'
import type { FieldDef } from '../types'

export const FIELDS: FieldDef[] = [...fields1, ...fields2, ...fields3]

export function getField(id: string): FieldDef {
  return FIELDS.find((f) => f.id === id) ?? FIELDS[FIELDS.length - 1]
}

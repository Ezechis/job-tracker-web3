import { msToDateInput } from './dates'
import type { Application, ApplicationInput, ApplicationPatch } from './types'

const TEXT_FIELDS = ['company', 'role', 'status', 'notes'] as const
const DATE_FIELDS = ['applied_date', 'follow_up_date'] as const

/**
 * The fields of `values` that differ from `initial`. Edits must PATCH only these:
 * the backend resets `reminder_dismissed` whenever `follow_up_date` is present, so
 * resending an unchanged follow-up date would bring a dismissed reminder back.
 * Dates are compared at day precision, the precision the form edits them at.
 */
export function changedFields(initial: Application, values: ApplicationInput): ApplicationPatch {
  const text = TEXT_FIELDS.filter((k) => values[k] !== initial[k])
  const dates = DATE_FIELDS.filter((k) => msToDateInput(values[k]) !== msToDateInput(initial[k]))
  return Object.fromEntries([...text, ...dates].map((k) => [k, values[k]])) as ApplicationPatch
}

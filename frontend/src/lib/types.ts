export const STATUSES = ['Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected'] as const
export type Status = (typeof STATUSES)[number]

export interface Application {
  id: number
  user_address: string
  company: string
  role: string
  status: Status
  applied_date: number | null
  follow_up_date: number | null
  reminder_dismissed: boolean
  notes: string | null
  portfolio_cid: string | null
  portfolio_hash: string | null
  tx_hash: string | null
  created_at: number
  updated_at: number
}

export interface ApplicationInput {
  company: string
  role: string
  status: Status
  applied_date: number | null
  follow_up_date: number | null
  notes: string | null
}

export type ApplicationPatch = Partial<ApplicationInput> & {
  portfolio_cid?: string | null
  portfolio_hash?: string | null
  tx_hash?: string | null
}

export interface Reminders {
  due: Application[]
  overdue: Application[]
}

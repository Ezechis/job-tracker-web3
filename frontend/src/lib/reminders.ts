import type { Application } from './types'

const DAY_MS = 86_400_000
export type ReminderFlag = 'overdue' | 'due' | null

export function startOfUtcDay(ms: number): number {
  return ms - (((ms % DAY_MS) + DAY_MS) % DAY_MS)
}

/** Mirrors backend: follow_up_date <= now and not dismissed; `due` = today (UTC), else `overdue`. */
export function reminderFlag(app: Application, now: number): ReminderFlag {
  if (app.follow_up_date == null || app.reminder_dismissed) return null
  if (app.follow_up_date > now) return null
  return app.follow_up_date >= startOfUtcDay(now) ? 'due' : 'overdue'
}

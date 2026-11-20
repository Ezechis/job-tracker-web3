import { API_BASE_URL } from '../config'
import type { Application, ApplicationInput, ApplicationPatch, Reminders } from './types'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  onUnauthorized = fn
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}, auth = true): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'include',
      headers: init.body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server')
  }
  if (res.status === 204) return undefined as T
  let body: { error?: string; details?: unknown } | null = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  if (!res.ok) {
    if (res.status === 401 && auth) onUnauthorized?.()
    throw new ApiError(res.status, body?.error ?? res.statusText ?? 'Request failed', body?.details)
  }
  return body as T
}

export const api = {
  getNonce: async () => (await request<{ nonce: string }>('/nonce', {}, false)).nonce,
  login: (message: string, signature: string) =>
    request<{ address: string }>('/login', { method: 'POST', body: { message, signature } }, false),
  logout: () => request<void>('/logout', { method: 'POST' }, false),
  listApplications: () => request<Application[]>('/api/applications'),
  createApplication: (input: ApplicationInput) =>
    request<Application>('/api/applications', { method: 'POST', body: input }),
  updateApplication: (id: number, patch: ApplicationPatch) =>
    request<Application>(`/api/applications/${id}`, { method: 'PATCH', body: patch }),
  deleteApplication: (id: number) => request<void>(`/api/applications/${id}`, { method: 'DELETE' }),
  getReminders: () => request<Reminders>('/api/reminders'),
  dismissReminder: (id: number) =>
    request<Application>(`/api/applications/${id}/reminder/dismiss`, { method: 'POST' }),
}

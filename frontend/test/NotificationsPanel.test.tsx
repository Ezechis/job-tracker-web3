// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NotificationsBell, NotificationsPanel } from '../src/components/NotificationsPanel'
import { api } from '../src/lib/api'
import type { Application } from '../src/lib/types'

vi.mock('../src/lib/api')

function makeApp(over: Partial<Application>): Application {
  return {
    id: 1,
    user_address: '0xabc',
    company: 'Acme',
    role: 'Engineer',
    status: 'Applied',
    applied_date: null,
    follow_up_date: null,
    reminder_dismissed: false,
    notes: null,
    portfolio_cid: null,
    portfolio_hash: null,
    tx_hash: null,
    created_at: 0,
    updated_at: 0,
    ...over,
  }
}

const A = makeApp({ id: 1, company: 'Acme', follow_up_date: Date.UTC(2026, 10, 20) })
const B = makeApp({ id: 2, company: 'Globex', role: 'Designer', follow_up_date: Date.UTC(2026, 10, 15) })

function renderPanel() {
  const onOpenApplication = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <NotificationsPanel onOpenApplication={onOpenApplication} />
    </QueryClientProvider>,
  )
  return { onOpenApplication }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(api.getReminders).mockResolvedValue({ due: [A], overdue: [B] })
  vi.mocked(api.dismissReminder).mockResolvedValue({ ...B, reminder_dismissed: true })
})

describe('NotificationsPanel', () => {
  it('shows due and overdue sections with follow-up dates', async () => {
    renderPanel()
    const due = await screen.findByRole('region', { name: 'Due today' })
    const overdue = screen.getByRole('region', { name: 'Overdue' })
    expect(within(due).getByText('Acme')).toBeTruthy()
    expect(within(due).getByText(/2026-11-20/)).toBeTruthy()
    expect(within(overdue).getByText('Globex')).toBeTruthy()
    expect(within(overdue).getByText(/2026-11-15/)).toBeTruthy()
  })

  it('dismisses an overdue reminder', async () => {
    renderPanel()
    const overdue = await screen.findByRole('region', { name: 'Overdue' })
    await userEvent.click(within(overdue).getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(api.dismissReminder).toHaveBeenCalledWith(2))
  })

  it('opens the application when the company is clicked', async () => {
    const { onOpenApplication } = renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Globex' }))
    expect(onOpenApplication).toHaveBeenCalledWith(2)
  })

  it('shows the empty state', async () => {
    vi.mocked(api.getReminders).mockResolvedValue({ due: [], overdue: [] })
    renderPanel()
    expect(await screen.findByText("You're all caught up.")).toBeTruthy()
  })

  it('shows an error alert', async () => {
    vi.mocked(api.getReminders).mockRejectedValue(new Error('reminders down'))
    renderPanel()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/reminders down/)
  })
})

describe('NotificationsBell', () => {
  it('shows a count badge when count > 0 and fires onClick', async () => {
    const onClick = vi.fn()
    render(<NotificationsBell count={3} onClick={onClick} />)
    const bell = screen.getByRole('button', { name: 'Notifications' })
    expect(bell.textContent).toContain('3')
    await userEvent.click(bell)
    expect(onClick).toHaveBeenCalled()
  })

  it('hides the badge when count is 0', () => {
    render(<NotificationsBell count={0} onClick={() => {}} />)
    expect(screen.queryByTestId('notifications-count')).toBeNull()
  })
})

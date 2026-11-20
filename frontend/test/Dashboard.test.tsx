// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '../src/components/Dashboard'
import { api } from '../src/lib/api'
import type { Application } from '../src/lib/types'

vi.mock('../src/lib/api')

const DAY = 86_400_000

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

function renderDashboard() {
  const handlers = { onAdd: vi.fn(), onEdit: vi.fn(), onProof: vi.fn() }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <Dashboard {...handlers} />
    </QueryClientProvider>,
  )
  return handlers
}

const apps = [
  makeApp({ id: 1, company: 'Acme', follow_up_date: Date.now() - 2 * DAY }),
  makeApp({ id: 2, company: 'Globex', status: 'Offer', tx_hash: '0xdeadbeef' }),
]

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(api.listApplications).mockResolvedValue(apps)
  vi.mocked(api.updateApplication).mockResolvedValue(apps[0])
  vi.mocked(api.deleteApplication).mockResolvedValue(undefined)
})

describe('Dashboard', () => {
  it('renders rows, badges, overdue flag and proof link', async () => {
    renderDashboard()
    expect(await screen.findByText('Acme')).toBeTruthy()
    expect(screen.getByText('Globex')).toBeTruthy()
    expect(screen.getByText('Overdue')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Anchored' })
    expect(link.getAttribute('href')).toBe('https://sepolia.etherscan.io/tx/0xdeadbeef')
    expect(document.querySelector('.badge')).toBeTruthy()
  })

  it('shows the empty state', async () => {
    vi.mocked(api.listApplications).mockResolvedValue([])
    renderDashboard()
    expect(await screen.findByText(/No applications yet/)).toBeTruthy()
  })

  it('shows an error with Retry', async () => {
    vi.mocked(api.listApplications).mockRejectedValue(new Error('down'))
    renderDashboard()
    expect(await screen.findByText(/down/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('updates status through the row select', async () => {
    renderDashboard()
    const select = await screen.findByLabelText('Status for Acme')
    await userEvent.selectOptions(select, 'Offer')
    await waitFor(() => expect(api.updateApplication).toHaveBeenCalledWith(1, { status: 'Offer' }))
  })

  it('deletes in two steps', async () => {
    renderDashboard()
    await screen.findByText('Acme')
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    expect(api.deleteApplication).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(api.deleteApplication).toHaveBeenCalledWith(1))
  })

  it('disables Confirm delete while the delete is pending', async () => {
    vi.mocked(api.deleteApplication).mockReturnValue(new Promise(() => {}))
    renderDashboard()
    await screen.findByText('Acme')
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    const confirm = screen.getByRole('button', { name: 'Confirm delete' })
    await userEvent.click(confirm)
    await waitFor(() => expect(confirm).toBeDisabled())
    await userEvent.click(confirm)
    expect(api.deleteApplication).toHaveBeenCalledTimes(1)
  })

  it('cancel aborts the delete', async () => {
    renderDashboard()
    await screen.findByText('Acme')
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Confirm delete' })).toBeNull()
    expect(api.deleteApplication).not.toHaveBeenCalled()
  })

  it('fires onAdd, onEdit and onProof', async () => {
    const h = renderDashboard()
    await screen.findByText('Acme')
    await userEvent.click(screen.getByRole('button', { name: 'Add application' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Edit' })[1])
    await userEvent.click(screen.getAllByRole('button', { name: 'Proof' })[0])
    expect(h.onAdd).toHaveBeenCalled()
    expect(h.onEdit).toHaveBeenCalledWith(2)
    expect(h.onProof).toHaveBeenCalledWith(1)
  })
})

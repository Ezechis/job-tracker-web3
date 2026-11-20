// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApplicationForm } from '../src/components/ApplicationForm'
import type { Application } from '../src/lib/types'

function setup(props: Partial<React.ComponentProps<typeof ApplicationForm>> = {}) {
  const onSubmit = vi.fn()
  const onCancel = vi.fn()
  render(<ApplicationForm onSubmit={onSubmit} onCancel={onCancel} {...props} />)
  return { onSubmit, onCancel }
}

describe('ApplicationForm', () => {
  it('shows validation and does not submit when company is empty', async () => {
    const { onSubmit } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Company is required')).toBeTruthy()
    expect(screen.getByText('Role is required')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits all filled values', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText('Company'), 'Acme')
    await userEvent.type(screen.getByLabelText('Role'), 'Engineer')
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Applied')
    await userEvent.type(screen.getByLabelText('Applied date'), '2026-11-18')
    await userEvent.type(screen.getByLabelText('Follow-up date'), '2026-11-25')
    await userEvent.type(screen.getByLabelText('Notes'), 'hi')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith({
      company: 'Acme',
      role: 'Engineer',
      status: 'Applied',
      applied_date: Date.UTC(2026, 10, 18),
      follow_up_date: Date.UTC(2026, 10, 25),
      notes: 'hi',
    })
  })

  it('trims strings and submits empty optionals as null', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText('Company'), '  Acme  ')
    await userEvent.type(screen.getByLabelText('Role'), ' Engineer ')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith({
      company: 'Acme',
      role: 'Engineer',
      status: 'Saved',
      applied_date: null,
      follow_up_date: null,
      notes: null,
    })
  })

  it('rejects company/role over 200 and notes over 5000 characters', async () => {
    const { onSubmit } = setup()
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'a'.repeat(201) } })
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'b'.repeat(201) } })
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'c'.repeat(5001) } })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Company must be 200 characters or fewer')).toBeTruthy()
    expect(screen.getByText('Role must be 200 characters or fewer')).toBeTruthy()
    expect(screen.getByText('Notes must be 5000 characters or fewer')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('accepts values exactly at the limits', async () => {
    const { onSubmit } = setup()
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'a'.repeat(200) } })
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'b'.repeat(200) } })
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'c'.repeat(5000) } })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('prefills fields from initial', () => {
    const initial = {
      id: 1,
      company: 'Globex',
      role: 'Dev',
      status: 'Interviewing',
      applied_date: Date.UTC(2026, 10, 1),
      follow_up_date: Date.UTC(2026, 10, 9),
      notes: 'note',
    } as Application
    setup({ initial })
    expect((screen.getByLabelText('Company') as HTMLInputElement).value).toBe('Globex')
    expect((screen.getByLabelText('Role') as HTMLInputElement).value).toBe('Dev')
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('Interviewing')
    expect((screen.getByLabelText('Applied date') as HTMLInputElement).value).toBe('2026-11-01')
    expect((screen.getByLabelText('Follow-up date') as HTMLInputElement).value).toBe('2026-11-09')
    expect((screen.getByLabelText('Notes') as HTMLTextAreaElement).value).toBe('note')
  })

  it('renders the error prop in an alert and disables Save while submitting', () => {
    setup({ error: 'Boom', submitting: true })
    expect(screen.getByRole('alert').textContent).toContain('Boom')
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

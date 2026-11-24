// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, getInitialTheme, saveTheme } from '../src/theme'

function mockMatchMedia(dark: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: dark && q.includes('dark'), media: q }))
}

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    mockMatchMedia(false)
  })

  it('defaults to light when nothing saved and OS is light', () => {
    expect(getInitialTheme()).toBe('light')
  })
  it('follows prefers-color-scheme on first load', () => {
    mockMatchMedia(true)
    expect(getInitialTheme()).toBe('dark')
  })
  it('prefers the saved choice over the OS', () => {
    mockMatchMedia(true)
    localStorage.setItem('jt.theme', 'light')
    expect(getInitialTheme()).toBe('light')
  })
  it('ignores garbage saved values', () => {
    localStorage.setItem('jt.theme', 'purple')
    expect(getInitialTheme()).toBe('light')
  })
  it('applyTheme sets data-theme on <html>', () => {
    applyTheme('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })
  it('saveTheme persists and survives a throwing localStorage', () => {
    saveTheme('dark')
    expect(localStorage.getItem('jt.theme')).toBe('dark')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(() => saveTheme('light')).not.toThrow()
    vi.restoreAllMocks()
  })
  it('getInitialTheme survives a throwing localStorage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(getInitialTheme()).toBe('light')
    vi.restoreAllMocks()
  })
})

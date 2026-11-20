import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { api, ApiError, setUnauthorizedHandler } from '../src/lib/api'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

describe('api client', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    setUnauthorizedHandler(null)
  })

  it('sends credentials: include and parses JSON', async () => {
    fetchMock.mockResolvedValue(json(200, []))
    await expect(api.listApplications()).resolves.toEqual([])
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost:3001/api/applications')
    expect(init.credentials).toBe('include')
  })

  it('POSTs a JSON body with a content-type header', async () => {
    fetchMock.mockResolvedValue(json(200, { address: '0xabc' }))
    await api.login('msg', '0xsig')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost:3001/login')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ message: 'msg', signature: '0xsig' })
  })

  it('getNonce unwraps the nonce', async () => {
    fetchMock.mockResolvedValue(json(200, { nonce: 'abc12345' }))
    await expect(api.getNonce()).resolves.toBe('abc12345')
  })

  it('PATCHes /api/applications/:id', async () => {
    fetchMock.mockResolvedValue(json(200, { id: 7 }))
    await api.updateApplication(7, { status: 'Offer' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost:3001/api/applications/7')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body)).toEqual({ status: 'Offer' })
  })

  it('handles 204 on delete and posts dismiss', async () => {
    fetchMock.mockResolvedValueOnce(json(204))
    await expect(api.deleteApplication(3)).resolves.toBeUndefined()
    fetchMock.mockResolvedValueOnce(json(200, { id: 3 }))
    await api.dismissReminder(3)
    expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:3001/api/applications/3/reminder/dismiss')
    expect(fetchMock.mock.calls[1][1].method).toBe('POST')
  })

  it('throws ApiError with status, message and details', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'Invalid request', details: [{ path: 'company', message: 'Required' }] }))
    await expect(api.createApplication({} as never)).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Invalid request',
    })
  })

  it('calls the unauthorized handler on 401 for /api routes but not for /login', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    fetchMock.mockResolvedValueOnce(json(401, { error: 'Not authenticated' }))
    await expect(api.listApplications()).rejects.toBeInstanceOf(ApiError)
    expect(handler).toHaveBeenCalledTimes(1)
    fetchMock.mockResolvedValueOnce(json(401, { error: 'Signature verification failed' }))
    await expect(api.login('m', '0x1')).rejects.toBeInstanceOf(ApiError)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('wraps network failures in an ApiError with status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(api.getReminders()).rejects.toMatchObject({ status: 0, message: 'Cannot reach the server' })
  })
})

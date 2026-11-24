import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { Wallet } from 'ethers'
import { makeTestApp, loginAgent } from './helpers'

const sample = { company: 'Acme', role: 'Engineer' }
const HASH = '0x' + 'cd'.repeat(32)

async function setup() {
  const t = await makeTestApp()
  const alice = Wallet.createRandom()
  const bob = Wallet.createRandom()
  return {
    ...t,
    alice,
    bob,
    a: await loginAgent(t.app, alice),
    b: await loginAgent(t.app, bob),
  }
}

describe('authentication', () => {
  it('rejects every applications route without a session', async () => {
    const { app } = await makeTestApp()
    expect((await request(app).get('/api/applications')).status).toBe(401)
    expect((await request(app).post('/api/applications').send(sample)).status).toBe(401)
    expect((await request(app).patch('/api/applications/1').send({ notes: 'x' })).status).toBe(401)
    expect((await request(app).delete('/api/applications/1')).status).toBe(401)
  })
})

describe('POST /api/applications', () => {
  it('creates an application owned by the JWT address with defaults', async () => {
    const { a, alice, setNow } = await setup()
    setNow(1_800_000_000_000)
    const res = await a.post('/api/applications').send(sample)
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      company: 'Acme',
      role: 'Engineer',
      status: 'Saved',
      user_address: alice.address.toLowerCase(),
      reminder_dismissed: false,
      applied_date: null,
      follow_up_date: null,
      created_at: 1_800_000_000_000,
      updated_at: 1_800_000_000_000,
    })
    expect(typeof res.body.id).toBe('number')
  })

  it('refuses a client-supplied user_address (400)', async () => {
    const { a, bob } = await setup()
    const res = await a.post('/api/applications').send({ ...sample, user_address: bob.address })
    expect(res.status).toBe(400)
  })

  it.each([
    ['invalid status', { ...sample, status: 'Ghosted' }],
    ['empty company', { company: '', role: 'x' }],
    ['missing role', { company: 'x' }],
    ['string date', { ...sample, applied_date: '2026-01-01' }],
    ['bad hash', { ...sample, portfolio_hash: '0x12' }],
  ])('400 with zod details for %s', async (_name, body) => {
    const { a } = await setup()
    const res = await a.post('/api/applications').send(body)
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Invalid request')
    expect(Array.isArray(res.body.details)).toBe(true)
  })
})

describe('GET /api/applications', () => {
  it('lists only the caller’s applications', async () => {
    const { a, b } = await setup()
    await a.post('/api/applications').send({ company: 'A1', role: 'r' })
    await a.post('/api/applications').send({ company: 'A2', role: 'r' })
    await b.post('/api/applications').send({ company: 'B1', role: 'r' })

    const mine = await a.get('/api/applications')
    expect(mine.status).toBe(200)
    expect(mine.body.map((x: { company: string }) => x.company).sort()).toEqual(['A1', 'A2'])
    const theirs = await b.get('/api/applications')
    expect(theirs.body.map((x: { company: string }) => x.company)).toEqual(['B1'])
  })
})

describe('PATCH /api/applications/:id', () => {
  it('updates own application and bumps updated_at', async () => {
    const { a, setNow } = await setup()
    setNow(1_800_000_000_000)
    const created = (await a.post('/api/applications').send(sample)).body
    setNow(1_800_000_005_000)
    const res = await a.patch(`/api/applications/${created.id}`).send({ status: 'Applied', notes: 'sent cv' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      status: 'Applied',
      notes: 'sent cv',
      updated_at: 1_800_000_005_000,
      created_at: 1_800_000_000_000,
    })
  })

  it('stores portfolio proof metadata', async () => {
    const { a } = await setup()
    const created = (await a.post('/api/applications').send(sample)).body
    const res = await a
      .patch(`/api/applications/${created.id}`)
      .send({ portfolio_cid: 'bafyTEST', portfolio_hash: HASH, tx_hash: HASH })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ portfolio_cid: 'bafyTEST', portfolio_hash: HASH, tx_hash: HASH })
  })

  it('404s (and changes nothing) when patching another user’s application', async () => {
    const { a, b } = await setup()
    const created = (await a.post('/api/applications').send(sample)).body
    const res = await b.patch(`/api/applications/${created.id}`).send({ company: 'Hacked' })
    expect(res.status).toBe(404)
    const still = (await a.get('/api/applications')).body[0]
    expect(still.company).toBe('Acme')
  })

  it('404 for a nonexistent id; 400 for a bad id, empty body, unknown key, bad status', async () => {
    const { a } = await setup()
    expect((await a.patch('/api/applications/9999').send({ notes: 'x' })).status).toBe(404)
    expect((await a.patch('/api/applications/abc').send({ notes: 'x' })).status).toBe(400)
    const created = (await a.post('/api/applications').send(sample)).body
    expect((await a.patch(`/api/applications/${created.id}`).send({})).status).toBe(400)
    expect((await a.patch(`/api/applications/${created.id}`).send({ user_address: '0x1' })).status).toBe(400)
    expect((await a.patch(`/api/applications/${created.id}`).send({ status: 'nope' })).status).toBe(400)
  })
})

describe('DELETE /api/applications/:id', () => {
  it('deletes own application', async () => {
    const { a } = await setup()
    const created = (await a.post('/api/applications').send(sample)).body
    expect((await a.delete(`/api/applications/${created.id}`)).status).toBe(204)
    expect((await a.get('/api/applications')).body).toEqual([])
  })

  it('404s (and deletes nothing) for another user’s application', async () => {
    const { a, b } = await setup()
    const created = (await a.post('/api/applications').send(sample)).body
    expect((await b.delete(`/api/applications/${created.id}`)).status).toBe(404)
    expect((await a.get('/api/applications')).body).toHaveLength(1)
  })

  it('400 for a non-numeric id', async () => {
    const { a } = await setup()
    expect((await a.delete('/api/applications/abc')).status).toBe(400)
  })
})

import request from 'supertest'
import { expect } from 'vitest'
import type { HDNodeWallet, Wallet } from 'ethers'
import { SiweMessage } from 'siwe'
import type { Express } from 'express'
import { loadConfig } from '../src/config'
import { openDb } from '../src/db'
import { createApp } from '../src/app'

export type TestWallet = Wallet | HDNodeWallet

export const TEST_DOMAIN = 'localhost:5173'

export async function makeTestApp(env: Record<string, string> = {}) {
  const config = loadConfig({ JWT_SECRET: 'test-secret', SIWE_DOMAIN: TEST_DOMAIN, ...env })
  const db = await openDb(':memory:')
  let current = Date.now()
  const app = createApp({ db, config, now: () => current })
  return { app, db, config, setNow: (ms: number) => void (current = ms) }
}

export async function signSiwe(wallet: TestWallet, nonce: string, overrides: { domain?: string } = {}) {
  const msg = new SiweMessage({
    domain: overrides.domain ?? TEST_DOMAIN,
    address: wallet.address,
    statement: 'Sign in to Job Tracker',
    uri: `http://${TEST_DOMAIN}`,
    version: '1',
    chainId: 11155111,
    nonce,
  })
  const message = msg.prepareMessage()
  return { message, signature: await wallet.signMessage(message) }
}

export async function loginAgent(app: Express, wallet: TestWallet) {
  const agent = request.agent(app)
  const { body } = await agent.get('/nonce')
  const { message, signature } = await signSiwe(wallet, body.nonce)
  const res = await agent.post('/login').send({ message, signature })
  expect(res.status).toBe(200)
  return agent
}

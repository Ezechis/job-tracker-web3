import { z } from 'zod'
import type { RequestHandler } from 'express'

export const STATUSES = ['Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected'] as const
export type Status = (typeof STATUSES)[number]

const epochMs = z.number().int().nonnegative()
const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'must be 0x-prefixed 32-byte hex')

const baseShape = {
  company: z.string().trim().min(1).max(200),
  role: z.string().trim().min(1).max(200),
  applied_date: epochMs.nullable().optional(),
  follow_up_date: epochMs.nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  portfolio_cid: z.string().min(1).max(200).nullable().optional(),
  portfolio_hash: hex32.nullable().optional(),
  tx_hash: hex32.nullable().optional(),
}

export const createApplicationSchema = z
  .object({ ...baseShape, status: z.enum(STATUSES).default('Saved') })
  .strict()
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>

export const updateApplicationSchema = z
  .object({ ...baseShape, status: z.enum(STATUSES) })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' })
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>

export const loginSchema = z
  .object({
    message: z.string().min(1).max(4000),
    signature: z.string().regex(/^0x[0-9a-fA-F]+$/).max(1000),
  })
  .strict()

export const idParamSchema = z.coerce.number().int().positive()

export function parseId(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) return null
  const n = Number(raw)
  return Number.isSafeInteger(n) ? n : null
}

export function validateBody<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      res.status(400).json({
        error: 'Invalid request',
        details: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      })
      return
    }
    req.body = result.data
    next()
  }
}

import { describe, it, expect, vi } from 'vitest'
import { wrap } from './wrap.js'
import type { Request, Response, NextFunction } from 'express'

describe('wrap', () => {
  it('calls the handler with req, res, next', () => {
    const handler = vi.fn()
    const req = {} as Request
    const res = {} as Response
    const next = vi.fn() as NextFunction

    wrap(handler)(req, res, next)

    expect(handler).toHaveBeenCalledWith(req, res, next)
  })

  it('passes thrown errors to next', () => {
    const error = new Error('test error')
    const handler = vi.fn(() => {
      throw error
    })
    const req = {} as Request
    const res = {} as Response
    const next = vi.fn() as NextFunction

    wrap(handler)(req, res, next)

    expect(next).toHaveBeenCalledWith(error)
  })
})

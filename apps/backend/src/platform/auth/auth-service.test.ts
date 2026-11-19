import { vi, describe, it, expect, beforeEach } from 'vitest'

const mockDbGet = vi.hoisted(() => vi.fn())
const mockDbRun = vi.hoisted(() => vi.fn())
const mockDbAll = vi.hoisted(() => vi.fn())
const mockPrepare = vi.hoisted(() =>
  vi.fn(() => ({ get: mockDbGet, run: mockDbRun, all: mockDbAll })),
)
const mockPragma = vi.hoisted(() => vi.fn())
const mockDatabase = vi.hoisted(
  () =>
    function () {
      return { prepare: mockPrepare, pragma: mockPragma }
    },
)
const mockBcryptHash = vi.hoisted(() => vi.fn())
const mockSignUpEmail = vi.hoisted(() => vi.fn())
const mockGetSession = vi.hoisted(() => vi.fn())
const mockConfig = vi.hoisted(() => ({
  authOwnerPassword: 'test-owner-password',
  authMode: 'password' as const,
  betterAuthSecret: 'test-secret',
  betterAuthUrl: 'http://localhost:3000',
  corsOrigin: 'http://localhost:5173',
  databasePath: 'data/test.db',
  isProd: false,
}))
const mockLogger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }))

vi.mock('better-sqlite3', () => ({ default: mockDatabase }))

vi.mock('bcryptjs', () => ({
  default: {
    hash: mockBcryptHash,
  },
  hash: mockBcryptHash,
}))

vi.mock('better-auth', () => ({
  betterAuth: vi.fn(() => ({
    api: {
      signUpEmail: mockSignUpEmail,
      getSession: mockGetSession,
    },
  })),
}))

vi.mock('better-auth/node', () => ({
  toNodeHandler: vi.fn(() => vi.fn()),
}))

vi.mock('better-auth/plugins', () => ({
  username: vi.fn(() => ({ id: 'username' })),
}))

vi.mock('../../config/index.js', () => ({
  config: mockConfig,
}))

vi.mock('../../utils/logger.js', () => ({
  logger: mockLogger,
}))

import { seedOwner, createUser, resetPassword, listUsers, requireAuth } from './auth-service.js'
import type { UserResponse } from './auth.schemas.js'
import type { Request, Response } from 'express'

describe('seedOwner', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConfig.authOwnerPassword = 'test-owner-password'
  })

  it('skips when AUTH_OWNER_PASSWORD is empty', async () => {
    mockConfig.authOwnerPassword = ''
    await seedOwner()
    expect(mockSignUpEmail).not.toHaveBeenCalled()
    expect(mockLogger.info).toHaveBeenCalledWith(
      'Owner seeding skipped: AUTH_OWNER_PASSWORD is not set',
    )
  })

  it('calls signUpEmail with owner credentials when AUTH_OWNER_PASSWORD is set', async () => {
    mockSignUpEmail.mockResolvedValueOnce({ user: { id: 'owner-id' } })
    await seedOwner()
    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: 'owner@mail.local',
        name: 'Owner',
        password: 'test-owner-password',
      },
    })
    expect(mockLogger.info).toHaveBeenCalledWith('Owner account successfully seeded')
  })

  it('handles "already exists" without throwing', async () => {
    mockSignUpEmail.mockRejectedValueOnce(new Error('User already exists'))
    await expect(seedOwner()).resolves.toBeUndefined()
    expect(mockLogger.info).toHaveBeenCalledWith('Owner account already exists (owner@mail.local)')
  })

  it('handles "already used" without throwing', async () => {
    mockSignUpEmail.mockRejectedValueOnce(new Error('Email already used'))
    await expect(seedOwner()).resolves.toBeUndefined()
    expect(mockLogger.info).toHaveBeenCalledWith('Owner account already exists (owner@mail.local)')
  })

  it('rethrows unexpected errors', async () => {
    mockSignUpEmail.mockRejectedValueOnce(new Error('Database disk image is malformed'))
    await expect(seedOwner()).rejects.toThrow('Database disk image is malformed')
    expect(mockLogger.error).toHaveBeenCalled()
  })
})

describe('createUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls signUpEmail and returns user id', async () => {
    mockSignUpEmail.mockResolvedValueOnce({ user: { id: 'new-user-id' } })
    const result = await createUser({
      email: 'user@example.com',
      password: 'password123',
      name: 'Test User',
    })
    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: 'user@example.com',
        password: 'password123',
        name: 'Test User',
      },
    })
    expect(result).toBe('new-user-id')
  })

  it('includes username when provided', async () => {
    mockSignUpEmail.mockResolvedValueOnce({ user: { id: 'user-with-username' } })
    const result = await createUser({
      email: 'user@example.com',
      password: 'password123',
      name: 'Test User',
      username: 'testuser',
    })
    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: 'user@example.com',
        password: 'password123',
        name: 'Test User',
        username: 'testuser',
      },
    })
    expect(result).toBe('user-with-username')
  })

  it('omits username when not provided', async () => {
    mockSignUpEmail.mockResolvedValueOnce({ user: { id: 'no-username' } })
    await createUser({
      email: 'user@example.com',
      password: 'password123',
      name: 'Test User',
    })
    const callBody = mockSignUpEmail.mock.calls[0][0].body
    expect(callBody).not.toHaveProperty('username')
  })

  it('propagates signUpEmail rejection', async () => {
    mockSignUpEmail.mockRejectedValueOnce(new Error('Email already exists'))
    await expect(
      createUser({ email: 'dup@example.com', password: 'pwd', name: 'Dup' }),
    ).rejects.toThrow('Email already exists')
  })
})

describe('resetPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('throws "User not found" when user does not exist', async () => {
    mockDbGet.mockReturnValueOnce(undefined)
    await expect(resetPassword('missing@example.com', 'newPassword123')).rejects.toThrow(
      'User not found',
    )
    expect(mockBcryptHash).not.toHaveBeenCalled()
    expect(mockDbRun).not.toHaveBeenCalled()
  })

  it('hashes password with salt rounds 10 and updates account table', async () => {
    mockDbGet.mockReturnValueOnce({ id: 'user-123' })
    mockBcryptHash.mockResolvedValueOnce('hashed_pwd_abc')
    await resetPassword('user@example.com', 'newSecret')
    expect(mockBcryptHash).toHaveBeenCalledWith('newSecret', 10)
    expect(mockPrepare).toHaveBeenCalledWith(
      "UPDATE account SET password = ? WHERE userId = ? AND providerId = 'credential'",
    )
    expect(mockDbRun).toHaveBeenCalledWith('hashed_pwd_abc', 'user-123')
  })

  it('propagates bcrypt failure', async () => {
    mockDbGet.mockReturnValueOnce({ id: 'user-123' })
    mockBcryptHash.mockRejectedValueOnce(new Error('bcrypt failure'))
    await expect(resetPassword('user@example.com', 'pwd')).rejects.toThrow('bcrypt failure')
    expect(mockDbRun).not.toHaveBeenCalled()
  })

  it('propagates db.prepare/run failure', async () => {
    mockDbGet.mockReturnValueOnce({ id: 'user-123' })
    mockBcryptHash.mockResolvedValueOnce('hash')
    mockDbRun.mockImplementationOnce(() => {
      throw new Error('disk full')
    })
    await expect(resetPassword('user@example.com', 'pwd')).rejects.toThrow('disk full')
  })
})

describe('listUsers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns empty array when user table has no rows', () => {
    mockDbAll.mockReturnValueOnce([])
    const result = listUsers()
    expect(result).toEqual([])
  })

  it('maps emailVerified from 1 to true and 0 to false', () => {
    const rawRows = [
      {
        id: '1',
        name: 'Alice',
        email: 'alice@example.com',
        username: 'alice',
        image: null,
        emailVerified: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: '2',
        name: 'Bob',
        email: 'bob@example.com',
        username: null,
        image: 'avatar.png',
        emailVerified: 0,
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ]
    mockDbAll.mockReturnValueOnce(rawRows)
    const result: UserResponse[] = listUsers()
    expect(result[0].emailVerified).toBe(true)
    expect(result[1].emailVerified).toBe(false)
  })

  it('passes through all user fields faithfully', () => {
    const rawRow = {
      id: 'abc-123',
      name: 'Carol Danvers',
      email: 'carol@example.com',
      username: 'captain',
      image: 'https://example.com/pic.jpg',
      emailVerified: 1,
      createdAt: '2026-03-01T12:00:00.000Z',
      updatedAt: '2026-03-02T12:00:00.000Z',
    }
    mockDbAll.mockReturnValueOnce([rawRow])
    const [user] = listUsers()
    expect(user).toEqual({
      id: 'abc-123',
      name: 'Carol Danvers',
      email: 'carol@example.com',
      username: 'captain',
      image: 'https://example.com/pic.jpg',
      emailVerified: true,
      createdAt: '2026-03-01T12:00:00.000Z',
      updatedAt: '2026-03-02T12:00:00.000Z',
    })
  })
})

describe('requireAuth', () => {
  const mockRes = () => {
    const statusFn = vi.fn()
    const jsonFn = vi.fn()
    const res = {
      locals: {},
      status: statusFn,
      json: jsonFn,
    }
    statusFn.mockReturnValue(res)
    jsonFn.mockReturnValue(res)
    return { res: res as unknown as Response, statusFn, jsonFn }
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls next() when a valid session exists', async () => {
    mockGetSession.mockResolvedValueOnce({ session: { id: 's1' }, user: { id: 'u1' } })
    const req = { headers: { cookie: 'session_token=valid' } } as unknown as Request
    const { res, statusFn } = mockRes()
    const next = vi.fn()

    await requireAuth(req, res, next)
    expect(next).toHaveBeenCalled()
    expect(statusFn).not.toHaveBeenCalled()
  })

  it('returns 401 when getSession returns null', async () => {
    mockGetSession.mockResolvedValueOnce(null)
    const req = { method: 'GET', headers: {} } as unknown as Request
    const { res, statusFn, jsonFn } = mockRes()
    const next = vi.fn()

    await requireAuth(req, res, next)
    expect(next).not.toHaveBeenCalled()
    expect(statusFn).toHaveBeenCalledWith(401)
    expect(jsonFn).toHaveBeenCalledWith({ message: 'Unauthorized' })
  })

  it('returns 403 on mutating method with untrusted Origin', async () => {
    mockGetSession.mockResolvedValueOnce({ session: { id: 's1' }, user: { id: 'u1' } })
    const req = {
      method: 'POST',
      headers: { cookie: 'session_token=valid', origin: 'https://evil.example.com' },
    } as unknown as Request
    const { res, statusFn, jsonFn } = mockRes()
    const next = vi.fn()

    await requireAuth(req, res, next)
    expect(next).not.toHaveBeenCalled()
    expect(statusFn).toHaveBeenCalledWith(403)
    expect(jsonFn).toHaveBeenCalledWith({ message: 'Forbidden' })
  })

  it('calls next() on mutating method with trusted corsOrigin', async () => {
    mockGetSession.mockResolvedValueOnce({ session: { id: 's1' }, user: { id: 'u1' } })
    const req = {
      method: 'POST',
      headers: { cookie: 'session_token=valid', origin: 'http://localhost:5173' },
    } as unknown as Request
    const { res, statusFn } = mockRes()
    const next = vi.fn()

    await requireAuth(req, res, next)
    expect(next).toHaveBeenCalled()
    expect(statusFn).not.toHaveBeenCalled()
  })

  it('calls next() on mutating method with Sec-Fetch-Site: same-origin when Origin is absent', async () => {
    mockGetSession.mockResolvedValueOnce({ session: { id: 's1' }, user: { id: 'u1' } })
    const req = {
      method: 'PATCH',
      headers: { cookie: 'session_token=valid', 'sec-fetch-site': 'same-origin' },
    } as unknown as Request
    const { res, statusFn } = mockRes()
    const next = vi.fn()

    await requireAuth(req, res, next)
    expect(next).toHaveBeenCalled()
    expect(statusFn).not.toHaveBeenCalled()
  })

  it('returns 403 on mutating method with cross-site Sec-Fetch-Site', async () => {
    mockGetSession.mockResolvedValueOnce({ session: { id: 's1' }, user: { id: 'u1' } })
    const req = {
      method: 'DELETE',
      headers: { cookie: 'session_token=valid', 'sec-fetch-site': 'cross-site' },
    } as unknown as Request
    const { res, statusFn, jsonFn } = mockRes()
    const next = vi.fn()

    await requireAuth(req, res, next)
    expect(next).not.toHaveBeenCalled()
    expect(statusFn).toHaveBeenCalledWith(403)
    expect(jsonFn).toHaveBeenCalledWith({ message: 'Forbidden' })
  })

  it('returns 403 on mutating method when both Origin and Sec-Fetch-Site are missing', async () => {
    mockGetSession.mockResolvedValueOnce({ session: { id: 's1' }, user: { id: 'u1' } })
    const req = {
      method: 'PUT',
      headers: { cookie: 'session_token=valid' },
    } as unknown as Request
    const { res, statusFn, jsonFn } = mockRes()
    const next = vi.fn()

    await requireAuth(req, res, next)
    expect(next).not.toHaveBeenCalled()
    expect(statusFn).toHaveBeenCalledWith(403)
    expect(jsonFn).toHaveBeenCalledWith({ message: 'Forbidden' })
  })

  it.each(['GET', 'HEAD', 'OPTIONS'])(
    'allows safe method %s without Origin or Sec-Fetch-Site',
    async (method) => {
      mockGetSession.mockResolvedValueOnce({ session: { id: 's1' }, user: { id: 'u1' } })
      const req = {
        method,
        headers: { cookie: 'session_token=valid' },
      } as unknown as Request
      const { res, statusFn } = mockRes()
      const next = vi.fn()

      await requireAuth(req, res, next)
      expect(next).toHaveBeenCalled()
      expect(statusFn).not.toHaveBeenCalled()
    },
  )
})

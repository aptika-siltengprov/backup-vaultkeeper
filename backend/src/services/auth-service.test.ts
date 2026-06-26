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
  authMode: 'password' as 'password' | 'full',
  authOwnerPassword: 'test-password' as string | undefined,
  betterAuthSecret: 'test-secret-32-chars-minimum-ok',
  betterAuthUrl: 'http://localhost:3000',
  corsOrigin: 'http://localhost:5173',
  databasePath: 'data/test.db',
}))
const mockLogger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }))

vi.mock(import('better-sqlite3'), () => ({ default: mockDatabase }) as any)

vi.mock(
  import('bcryptjs'),
  () =>
    ({
      default: { hash: mockBcryptHash },
      hash: mockBcryptHash,
    }) as any,
)

vi.mock(
  import('better-auth'),
  () =>
    ({
      betterAuth: vi.fn(() => ({
        api: { signUpEmail: mockSignUpEmail, getSession: mockGetSession },
      })),
    }) as any,
)

vi.mock(
  import('better-auth/node'),
  () =>
    ({
      toNodeHandler: vi.fn(() => vi.fn()),
    }) as any,
)

vi.mock(
  import('better-auth/plugins'),
  () =>
    ({
      username: vi.fn(() => ({ id: 'username' })),
    }) as any,
)

vi.mock(
  import('../config/index.js'),
  () =>
    ({
      config: mockConfig,
    }) as any,
)

vi.mock(
  import('../utils/logger.js'),
  () =>
    ({
      logger: mockLogger,
    }) as any,
)

import { seedOwner, createUser, resetPassword, listUsers, requireAuth } from './auth-service.js'
import type { UserResponse } from '../types/index.js'

describe('seedOwner', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConfig.authOwnerPassword = 'test-password'
  })

  it('skips seeding when AUTH_OWNER_PASSWORD is not set', async () => {
    mockConfig.authOwnerPassword = undefined

    await seedOwner()

    expect(mockDbGet).not.toHaveBeenCalled()
    expect(mockSignUpEmail).not.toHaveBeenCalled()
    expect(mockLogger.info).toHaveBeenCalledWith(
      'Owner seeding skipped: AUTH_OWNER_PASSWORD is not set',
    )
  })

  it('skips seeding when owner already exists', async () => {
    mockSignUpEmail.mockRejectedValue(new Error('User already exists'))

    await seedOwner()

    expect(mockSignUpEmail).toHaveBeenCalledTimes(1)
    expect(mockLogger.info).toHaveBeenCalledWith('Owner account already exists (owner@mail.local)')
  })

  it('creates owner when not found and password is set', async () => {
    mockSignUpEmail.mockResolvedValue({ token: 'test-token', user: { id: 'new-owner' } })

    await seedOwner()

    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: 'owner@mail.local',
        name: 'Owner',
        password: 'test-password',
      },
    })
    expect(mockLogger.info).toHaveBeenCalledWith('Owner account successfully seeded')
  })

  it('throws when signUpEmail fails', async () => {
    mockSignUpEmail.mockRejectedValue(new Error('Signup failed'))

    await expect(seedOwner()).rejects.toThrow('Signup failed')
    expect(mockLogger.error).toHaveBeenCalled()
  })
})

describe('createUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls signUpEmail with email, password, name, and username', async () => {
    mockSignUpEmail.mockResolvedValue({ user: { id: 'user-123' } })

    const userId = await createUser({
      email: 'test@test.com',
      password: 'secret123',
      name: 'Test User',
      username: 'testuser',
    })

    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: 'test@test.com',
        password: 'secret123',
        name: 'Test User',
        username: 'testuser',
      },
    })
    expect(userId).toBe('user-123')
  })

  it('calls signUpEmail without username when not provided', async () => {
    mockSignUpEmail.mockResolvedValue({ user: { id: 'user-456' } })

    const userId = await createUser({
      email: 'test@test.com',
      password: 'secret123',
      name: 'Test User',
    })

    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: 'test@test.com',
        password: 'secret123',
        name: 'Test User',
      },
    })
    expect(userId).toBe('user-456')
  })

  it('throws when signUpEmail rejects (e.g. duplicate email)', async () => {
    mockSignUpEmail.mockRejectedValue(new Error('User already exists'))

    await expect(
      createUser({
        email: 'existing@test.com',
        password: 'secret123',
        name: 'Existing',
      }),
    ).rejects.toThrow('User already exists')
  })
})

describe('resetPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('hashes password and updates account when user found by email', async () => {
    mockDbGet.mockReturnValue({ id: 'user-123' })
    mockBcryptHash.mockResolvedValue('$2a$10$hashedpassword')

    await resetPassword('test@test.com', 'new-secret')

    expect(mockDbGet).toHaveBeenCalledWith('test@test.com')
    expect(mockBcryptHash).toHaveBeenCalledWith('new-secret', 10)
    expect(mockDbRun).toHaveBeenCalledWith('$2a$10$hashedpassword', 'user-123')
  })

  it('throws when user not found', async () => {
    mockDbGet.mockReturnValue(undefined)

    await expect(resetPassword('missing@test.com', 'new-secret')).rejects.toThrow('User not found')

    expect(mockBcryptHash).not.toHaveBeenCalled()
    expect(mockDbRun).not.toHaveBeenCalled()
  })

  it('throws when DB query fails', async () => {
    mockDbGet.mockImplementation(() => {
      throw new Error('DB error')
    })

    await expect(resetPassword('test@test.com', 'new-secret')).rejects.toThrow('DB error')
  })

  it('throws when bcrypt fails', async () => {
    mockDbGet.mockReturnValue({ id: 'user-123' })
    mockBcryptHash.mockRejectedValue(new Error('Hash failed'))

    await expect(resetPassword('test@test.com', 'new-secret')).rejects.toThrow('Hash failed')
  })

  it('throws when update fails', async () => {
    mockDbGet.mockReturnValue({ id: 'user-123' })
    mockBcryptHash.mockResolvedValue('$2a$10$hashedpassword')
    mockDbRun.mockImplementation(() => {
      throw new Error('Update failed')
    })

    await expect(resetPassword('test@test.com', 'new-secret')).rejects.toThrow('Update failed')
  })
})

describe('listUsers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns an array of users with emailVerified as boolean', () => {
    mockDbAll.mockReturnValue([
      {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@test.com',
        username: 'alice',
        image: null,
        emailVerified: 1,
        createdAt: '2025-01-01T00:00:00.000Z',
        updatedAt: '2025-01-01T00:00:00.000Z',
      },
      {
        id: 'user-2',
        name: 'Bob',
        email: 'bob@test.com',
        username: null,
        image: 'https://example.com/bob.png',
        emailVerified: 0,
        createdAt: '2025-01-02T00:00:00.000Z',
        updatedAt: '2025-01-02T00:00:00.000Z',
      },
    ])

    const result = listUsers()

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual<UserResponse>({
      id: 'user-1',
      name: 'Alice',
      email: 'alice@test.com',
      username: 'alice',
      image: null,
      emailVerified: true,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    })
    expect(result[1]).toEqual<UserResponse>({
      id: 'user-2',
      name: 'Bob',
      email: 'bob@test.com',
      username: null,
      image: 'https://example.com/bob.png',
      emailVerified: false,
      createdAt: '2025-01-02T00:00:00.000Z',
      updatedAt: '2025-01-02T00:00:00.000Z',
    })
  })

  it('returns an empty array when no users exist', () => {
    mockDbAll.mockReturnValue([])

    const result = listUsers()

    expect(result).toEqual([])
  })

  it('queries the user table with all expected columns', () => {
    mockDbAll.mockReturnValue([])

    listUsers()

    expect(mockDbAll).toHaveBeenCalled()
    expect(mockPrepare).toHaveBeenCalledWith(
      'SELECT id, name, email, username, image, emailVerified, createdAt, updatedAt FROM user',
    )
  })
})

describe('requireAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls next() when session is valid', async () => {
    mockGetSession.mockResolvedValue({
      session: { id: 'session-id', userId: 'user-id' },
      user: { id: 'user-id', email: 'test@test.com' },
    })

    const req = { headers: { cookie: 'valid-session-cookie' } } as any
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as any
    const next = vi.fn()

    await requireAuth(req, res, next)

    expect(mockGetSession).toHaveBeenCalled()
    expect(mockGetSession.mock.calls[0][0].headers).toBeInstanceOf(Headers)
    expect(next).toHaveBeenCalled()
    expect(res.status).not.toHaveBeenCalled()
  })

  it('responds with 401 when no session', async () => {
    mockGetSession.mockResolvedValue(null)

    const req = { headers: {} } as any
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as any
    const next = vi.fn()

    await requireAuth(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ message: 'Unauthorized' })
    expect(next).not.toHaveBeenCalled()
  })
})

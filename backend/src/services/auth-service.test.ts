import { vi, describe, it, expect, beforeEach } from 'vitest'

const mockDbGet = vi.hoisted(() => vi.fn())
const mockDbRun = vi.hoisted(() => vi.fn())
const mockPrepare = vi.hoisted(() => vi.fn(() => ({ get: mockDbGet, run: mockDbRun })))
const mockDatabase = vi.hoisted(
  () =>
    function () {
      return { prepare: mockPrepare }
    },
)
const mockBcryptHash = vi.hoisted(() => vi.fn())
const mockSignUpEmail = vi.hoisted(() => vi.fn())
const mockConfig = vi.hoisted(() => ({
  authMode: 'password' as 'password' | 'full',
  authOwnerPassword: 'test-password' as string | undefined,
  betterAuthSecret: 'test-secret-32-chars-minimum-ok',
  betterAuthUrl: 'http://localhost:3000',
  corsOrigin: 'http://localhost:5173',
  databasePath: 'data/test.db',
}))
const mockLogger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }))

vi.mock('better-sqlite3', () => ({ default: mockDatabase }))

vi.mock('bcryptjs', () => ({
  default: { hash: mockBcryptHash },
  hash: mockBcryptHash,
}))

vi.mock('better-auth', () => ({
  betterAuth: vi.fn(() => ({
    api: { signUpEmail: mockSignUpEmail },
  })),
}))

vi.mock('better-auth/node', () => ({
  toNodeHandler: vi.fn(() => vi.fn()),
}))

vi.mock('better-auth/plugins', () => ({
  username: vi.fn(() => ({ id: 'username' })),
}))

vi.mock('../config/index.js', () => ({
  config: mockConfig,
}))

vi.mock('../utils/logger.js', () => ({
  logger: mockLogger,
}))

import { seedOwner, createUser, resetPassword } from './auth-service.js'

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
    mockDbGet.mockReturnValue({ id: 'existing-id' })

    await seedOwner()

    expect(mockSignUpEmail).not.toHaveBeenCalled()
    expect(mockLogger.info).toHaveBeenCalledWith('Owner account already exists (owner@mail.local)')
  })

  it('creates owner when not found and password is set', async () => {
    mockDbGet.mockReturnValue(undefined)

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

  it('throws when DB query fails', async () => {
    mockDbGet.mockImplementation(() => {
      throw new Error('DB query failed')
    })

    await expect(seedOwner()).rejects.toThrow('DB query failed')
    expect(mockLogger.error).toHaveBeenCalled()
  })

  it('throws when signUpEmail fails', async () => {
    mockDbGet.mockReturnValue(undefined)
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

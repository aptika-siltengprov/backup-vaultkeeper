import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { createUser } from '../platform/index.js'

export interface MockUserSeed {
  email: string
  name: string
  username: string
  password: string
}

export const MOCK_OPERATOR_USERS: MockUserSeed[] = [
  {
    email: 'alex.dev@meeatwork.local',
    name: 'Alex Developer',
    username: 'alexdev',
    password: 'DevSecurePassword2026!',
  },
  {
    email: 'sam.ops@meeatwork.local',
    name: 'Sam SRE',
    username: 'samops',
    password: 'OpsSecurePassword2026!',
  },
]

export async function seedUsers(): Promise<void> {
  for (const u of MOCK_OPERATOR_USERS) {
    try {
      const existing = db.prepare('SELECT id FROM user WHERE email = ?').get(u.email)
      if (!existing) {
        await createUser(u)
        logger.info(`Seeded mock operator user: ${u.email}`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.toLowerCase().includes('already exists')) {
        logger.warn(`Could not seed mock user ${u.email}: ${msg}`)
      }
    }
  }
}

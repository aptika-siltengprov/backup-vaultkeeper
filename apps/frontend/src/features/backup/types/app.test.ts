import { describe, expect, it } from 'vitest'
import { mapAppResponse, type AppResponse } from './app'

describe('mapAppResponse', () => {
  it('maps snake_case API payloads', () => {
    const raw: AppResponse = {
      id: 1,
      name: 'Billing',
      url: 'https://billing.example.com',
      description: 'Core billing',
      status: 'active',
      logo_path: '/uploads/billing.png',
      tags: ['prod'],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
      default_storage_target_id: 7,
      default_storage_target: { name: 'Main S3', status: 'active' },
      backup_schedule: '0 2 * * *',
      verification_schedule: '0 4 * * 0',
    }

    expect(mapAppResponse(raw)).toEqual({
      id: 1,
      name: 'Billing',
      url: 'https://billing.example.com',
      description: 'Core billing',
      status: 'active',
      logoPath: '/uploads/billing.png',
      tags: ['prod'],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
      defaultStorageTargetId: 7,
      defaultStorageTarget: { name: 'Main S3', status: 'active' },
      backupSchedule: '0 2 * * *',
      verificationSchedule: '0 4 * * 0',
    })
  })

  it('maps camelCase API payloads without losing defaultStorageTargetId', () => {
    const raw = {
      id: 2,
      name: 'Auth Service',
      url: 'https://auth.example.com',
      description: null,
      status: 'active',
      logoPath: '/uploads/auth.png',
      tags: ['core'],
      createdAt: '2026-02-01T00:00:00Z',
      updatedAt: '2026-02-02T00:00:00Z',
      defaultStorageTargetId: 12,
      defaultStorageTarget: { name: 'Local Vault', status: 'active' },
      backupSchedule: '0 3 * * *',
      verificationSchedule: '0 5 * * 0',
    } as unknown as AppResponse

    expect(mapAppResponse(raw)).toEqual({
      id: 2,
      name: 'Auth Service',
      url: 'https://auth.example.com',
      description: null,
      status: 'active',
      logoPath: '/uploads/auth.png',
      tags: ['core'],
      createdAt: '2026-02-01T00:00:00Z',
      updatedAt: '2026-02-02T00:00:00Z',
      defaultStorageTargetId: 12,
      defaultStorageTarget: { name: 'Local Vault', status: 'active' },
      backupSchedule: '0 3 * * *',
      verificationSchedule: '0 5 * * 0',
    })
  })
})

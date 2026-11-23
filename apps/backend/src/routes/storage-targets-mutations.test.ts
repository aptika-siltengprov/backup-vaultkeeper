import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../db.js'
import type { StorageTargetResponse } from '../modules/backup/index.js'
import { encrypt, decrypt } from '../utils/encryption.js'
import { config } from '../config/index.js'
import {
  setupStorageTargetsTestAuth,
  resetStorageTargetsDb,
} from './storage-targets-test-helpers.js'

describe('Storage Targets - Mutation (PUT/DELETE) API', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    const auth = await setupStorageTargetsTestAuth()
    app = auth.app
    sessionCookie = auth.sessionCookie
  })

  beforeEach(() => {
    resetStorageTargetsDb()
  })

  describe('PUT /api/storage-targets/:id', () => {
    it('updates non-secret fields on a local target', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Original Name', 'local', 'active', now, now, '/tmp/original')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Original Name') as { id: number }

      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Updated Name',
          description: 'Updated description',
          status: 'inactive',
        })

      expect(res.status).toBe(200)
      expect(res.body.id).toBe(target.id)
      expect(res.body.name).toBe('Updated Name')
      expect(res.body.description).toBe('Updated description')
      expect(res.body.status).toBe('inactive')
      expect(res.body.local_path).toBe('/tmp/original')
      expect(res.body.type).toBe('local')
    })

    it('preserves secrets when blank/omitted in the request', async () => {
      const now = new Date().toISOString()
      const encryptedAccess = encrypt('original-access-key', config.betterAuthSecret)
      const encryptedSecret = encrypt('original-secret-key', config.betterAuthSecret)

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          s3_endpoint, s3_bucket, s3_access_key, s3_secret_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'S3 Secret Preserve',
        's3',
        'active',
        now,
        now,
        'https://s3.amazonaws.com',
        'my-bucket',
        encryptedAccess,
        encryptedSecret,
      )

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('S3 Secret Preserve') as { id: number }

      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Renamed S3' })

      expect(res.status).toBe(200)
      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(target.id) as {
        s3_access_key: string
        s3_secret_key: string
        name: string
      }
      expect(row.s3_access_key).toBe(encryptedAccess)
      expect(row.s3_secret_key).toBe(encryptedSecret)
      expect(row.name).toBe('Renamed S3')

      const encryptedPrivKey = encrypt('old-private-key', config.betterAuthSecret)
      const encryptedPassword = encrypt('old-password', config.betterAuthSecret)

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          sftp_host, sftp_username, sftp_private_key, sftp_password, sftp_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'SFTP Secret Preserve',
        'sftp',
        'active',
        now,
        now,
        'sftp.example.com',
        'user',
        encryptedPrivKey,
        encryptedPassword,
        '/path',
      )

      const sftpTarget = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('SFTP Secret Preserve') as { id: number }

      const sftpRes = await request(app)
        .put(`/api/storage-targets/${sftpTarget.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Renamed SFTP', sftp_private_key: '', sftp_password: '   ' })

      expect(sftpRes.status).toBe(400)
      expect(sftpRes.body.message).toMatch(/sftp/i)
    })

    it('overwrites secrets when new value provided', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          s3_endpoint, s3_bucket, s3_access_key, s3_secret_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'S3 Secret Overwrite',
        's3',
        'active',
        now,
        now,
        'https://s3.amazonaws.com',
        'my-bucket',
        'old-key',
        'old-secret',
      )

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('S3 Secret Overwrite') as { id: number }

      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ s3_access_key: 'new-key', s3_secret_key: 'new-secret' })

      expect(res.status).toBe(200)
      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(target.id) as {
        s3_access_key: string
        s3_secret_key: string
      }
      expect(row.s3_access_key).not.toBe('new-key')
      expect(row.s3_secret_key).not.toBe('new-secret')
      expect(decrypt(row.s3_access_key, config.betterAuthSecret)).toBe('new-key')
      expect(decrypt(row.s3_secret_key, config.betterAuthSecret)).toBe('new-secret')

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          sftp_host, sftp_username, sftp_private_key, sftp_password, sftp_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'SFTP Secret Overwrite',
        'sftp',
        'active',
        now,
        now,
        'sftp.example.com',
        'user',
        'old-private-key',
        'old-password',
        '/path',
      )

      const sftpTarget = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('SFTP Secret Overwrite') as { id: number }

      const sftpRes = await request(app)
        .put(`/api/storage-targets/${sftpTarget.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ sftp_private_key: 'new-private-key', sftp_password: 'new-password' })

      expect(sftpRes.status).toBe(400)
      expect(sftpRes.body.message).toMatch(/sftp/i)
    })

    it('rejects type change with 400', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Local Target', 'local', 'active', now, now, '/tmp/local')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Local Target') as { id: number }

      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ type: 's3' })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors.type).toContain('Storage target type cannot be changed')
    })

    it('enforces name uniqueness excluding self', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Target A', 'local', 'active', now, now, '/tmp/a')

      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Target B', 'local', 'active', now, now, '/tmp/b')

      const targetA = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Target A') as { id: number }

      const res = await request(app)
        .put(`/api/storage-targets/${targetA.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Target B' })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors.name).toContain('Storage target name must be unique')
    })

    it('sets updated_at to a newer timestamp', async () => {
      const earlier = new Date(Date.now() - 5000).toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Time Test', 'local', 'active', earlier, earlier, '/tmp/time')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Time Test') as { id: number }

      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Time Test Updated' })

      expect(res.status).toBe(200)
      expect(new Date(res.body.updated_at).getTime()).toBeGreaterThan(new Date(earlier).getTime())
    })
  })

  describe('DELETE /api/storage-targets/:id', () => {
    it('soft-deletes target setting deleted_at and status=inactive, returns 204', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Delete Me', 'local', 'active', now, now, '/tmp/delete-me')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Delete Me') as { id: number }

      const res = await request(app)
        .delete(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(res.status).toBe(204)

      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(target.id) as {
        deleted_at: string | null
        status: string
      }
      expect(row.deleted_at).not.toBeNull()
      expect(row.status).toBe('inactive')
    })

    it('preserves secrets in DB after delete', async () => {
      const now = new Date().toISOString()
      const encryptedAccess = encrypt('keep-my-access-key', config.betterAuthSecret)
      const encryptedSecret = encrypt('keep-my-secret-key', config.betterAuthSecret)

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'S3 Secret Keep',
        's3',
        'active',
        now,
        now,
        'https://s3.amazonaws.com',
        'us-east-1',
        'my-bucket',
        encryptedAccess,
        encryptedSecret,
        'prefix/',
      )

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('S3 Secret Keep') as { id: number }

      await request(app)
        .delete(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(target.id) as {
        s3_access_key: string
        s3_secret_key: string
        deleted_at: string | null
        status: string
      }
      expect(row.s3_access_key).toBe(encryptedAccess)
      expect(row.s3_secret_key).toBe(encryptedSecret)
      expect(row.deleted_at).not.toBeNull()
      expect(row.status).toBe('inactive')
    })

    it('returns 404 for non-existent target', async () => {
      const res = await request(app)
        .delete('/api/storage-targets/99999')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Storage target not found')
    })

    it('returns 404 for already-deleted target', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      ).run('Already Deleted', 'local', 'inactive', now, now, now, '/tmp/deleted')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Already Deleted') as { id: number }

      const res = await request(app)
        .delete(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Storage target not found')
    })

    it('excludes deleted target from GET list', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Will Be Deleted', 'local', 'active', now, now, '/tmp/will-delete')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Will Be Deleted') as { id: number }

      await request(app)
        .delete(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      const listRes = await request(app).get('/api/storage-targets').set('Cookie', sessionCookie)

      expect(listRes.status).toBe(200)
      const names = (listRes.body as StorageTargetResponse[]).map((t) => t.name)
      expect(names).not.toContain('Will Be Deleted')
    })

    it('allows name reuse after delete', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Reusable Name', 'local', 'active', now, now, '/tmp/reusable')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Reusable Name') as { id: number }

      await request(app)
        .delete(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      const createRes = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Reusable Name',
          type: 'local',
          local_path: '/tmp/reborn',
        })

      expect(createRes.status).toBe(201)
      expect(createRes.body.name).toBe('Reusable Name')
    })

    it('blocks delete with 409 when active backup jobs exist, and clears project default_storage_target_id when deleted', async () => {
      const now = new Date().toISOString()
      const targetRes = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Active Job Target', 'local', 'active', now, now, '/tmp/active-job')
      const targetId = Number(targetRes.lastInsertRowid)

      const projRes = db
        .prepare(
          `INSERT INTO projects (name, key, default_storage_target_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run('Default Target Proj', 'DTP', targetId, now, now)
      const projectId = Number(projRes.lastInsertRowid)

      const jobId = `bk_active_${Date.now()}`
      db.prepare(
        `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
         VALUES (?, ?, ?, 'manual', 'in_progress', ?, ?, ?)`,
      ).run(jobId, projectId, targetId, now, now, now)

      const blockedRes = await request(app)
        .delete(`/api/storage-targets/${targetId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(blockedRes.status).toBe(409)

      // Mark job terminal and retry delete
      db.prepare("UPDATE backup_jobs SET status = 'success' WHERE id = ?").run(jobId)

      const deleteRes = await request(app)
        .delete(`/api/storage-targets/${targetId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(deleteRes.status).toBe(204)

      const projectRow = db
        .prepare('SELECT default_storage_target_id FROM projects WHERE id = ?')
        .get(projectId) as { default_storage_target_id: number | null }
      expect(projectRow.default_storage_target_id).toBeNull()
    })
  })
})

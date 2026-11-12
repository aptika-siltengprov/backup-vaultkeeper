import { db } from './db.js'
import { logger } from './utils/logger.js'
import { config } from './config/index.js'
import { encrypt, isEncrypted } from './utils/encryption.js'

export function initDatabase(): void {
  try {
    logger.info('Initializing SQLite database schema...')

    // Enable foreign keys support
    db.exec('PRAGMA foreign_keys = ON;')

    // Migrate existing apps table if it contains the column-level UNIQUE constraint on name
    const appsTableSql = db
      .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='apps'")
      .get() as { sql: string } | undefined
    if (
      appsTableSql &&
      (appsTableSql.sql.includes('UNIQUE') || appsTableSql.sql.includes('unique'))
    ) {
      logger.info('Migrating apps table to support soft delete name reuse...')
      db.transaction(() => {
        try {
          db.exec('PRAGMA foreign_keys = OFF;')

          db.exec(`
            CREATE TABLE apps_new (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL,
              url TEXT NOT NULL,
              description TEXT,
              status TEXT NOT NULL DEFAULT 'active',
              logo_path TEXT,
              trigger_token_hash TEXT,
              trigger_token_encrypted TEXT,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL,
              deleted_at TEXT
            );
          `)

          const columns = db.prepare('PRAGMA table_info(apps)').all() as { name: string }[]
          const hasDeletedAt = columns.some((col) => col.name === 'deleted_at')
          const hasTriggerTokenHash = columns.some((col) => col.name === 'trigger_token_hash')
          const hasTriggerTokenEncrypted = columns.some(
            (col) => col.name === 'trigger_token_encrypted',
          )

          const selectDeletedAt = hasDeletedAt ? 'deleted_at' : 'NULL'
          const selectHash = hasTriggerTokenHash ? 'trigger_token_hash' : 'NULL'
          const selectEncrypted = hasTriggerTokenEncrypted ? 'trigger_token_encrypted' : 'NULL'

          db.exec(`
            INSERT INTO apps_new (id, name, url, description, status, logo_path, trigger_token_hash, trigger_token_encrypted, created_at, updated_at, deleted_at)
            SELECT id, name, url, description, status, logo_path, ${selectHash}, ${selectEncrypted}, created_at, updated_at, ${selectDeletedAt} FROM apps;
          `)

          db.exec('DROP TABLE apps;')
          db.exec('ALTER TABLE apps_new RENAME TO apps;')
        } finally {
          db.exec('PRAGMA foreign_keys = ON;')
        }
      })()
      logger.info('Apps table migrated successfully')
    }

    // Create apps table without column-level UNIQUE constraint
    db.exec(`
      CREATE TABLE IF NOT EXISTS apps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        logo_path TEXT,
        trigger_token_hash TEXT,
        trigger_token_encrypted TEXT,
        default_storage_target_id INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        FOREIGN KEY (default_storage_target_id) REFERENCES storage_targets(id)
      );
    `)

    // Migrate apps table to add trigger_token_hash and trigger_token_encrypted columns if missing
    const appsColumns = db.prepare('PRAGMA table_info(apps)').all() as { name: string }[]
    const hasTriggerTokenHash = appsColumns.some((col) => col.name === 'trigger_token_hash')
    if (!hasTriggerTokenHash) {
      logger.info('Adding trigger_token_hash column to apps table...')
      db.exec('ALTER TABLE apps ADD COLUMN trigger_token_hash TEXT;')
    }
    const hasTriggerTokenEncrypted = appsColumns.some(
      (col) => col.name === 'trigger_token_encrypted',
    )
    if (!hasTriggerTokenEncrypted) {
      logger.info('Adding trigger_token_encrypted column to apps table...')
      db.exec('ALTER TABLE apps ADD COLUMN trigger_token_encrypted TEXT;')
    }
    const hasDefaultStorageTargetId = appsColumns.some(
      (col) => col.name === 'default_storage_target_id',
    )
    if (!hasDefaultStorageTargetId) {
      logger.info('Adding default_storage_target_id column to apps table...')
      db.exec(
        'ALTER TABLE apps ADD COLUMN default_storage_target_id INTEGER REFERENCES storage_targets(id);',
      )
    }
    const hasBackupSchedule = appsColumns.some((col) => col.name === 'backup_schedule')
    if (!hasBackupSchedule) {
      logger.info('Adding backup_schedule column to apps table...')
      db.exec('ALTER TABLE apps ADD COLUMN backup_schedule TEXT;')
    }
    const hasVerificationSchedule = appsColumns.some((col) => col.name === 'verification_schedule')
    if (!hasVerificationSchedule) {
      logger.info('Adding verification_schedule column to apps table...')
      db.exec('ALTER TABLE apps ADD COLUMN verification_schedule TEXT;')
    }

    // Create partial unique index for active apps' name uniqueness
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_apps_name_active ON apps(name) WHERE deleted_at IS NULL;
    `)

    // Create app_keys table
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app_id INTEGER NOT NULL,
        label TEXT NOT NULL,
        key_hash TEXT UNIQUE NOT NULL,
        key_prefix TEXT NOT NULL,
        last_used_at TEXT,
        revoked_at TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
      );
    `)

    // Create tags table
    db.exec(`
      CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL
      );
    `)

    // Create app_tags join table
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_tags (
        app_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        PRIMARY KEY (app_id, tag_id),
        FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );
    `)

    // Create storage_targets table
    db.exec(`
      CREATE TABLE IF NOT EXISTS storage_targets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('s3', 'local', 'sftp')),
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive')),
        description TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        s3_endpoint TEXT,
        s3_region TEXT,
        s3_bucket TEXT,
        s3_access_key TEXT,
        s3_secret_key TEXT,
        s3_path TEXT,
        local_path TEXT,
        sftp_host TEXT,
        sftp_port INTEGER,
        sftp_username TEXT,
        sftp_private_key TEXT,
        sftp_password TEXT,
        sftp_path TEXT
      );
    `)

    // Migrate storage_targets table to add sftp_password column if missing
    const columns = db.prepare('PRAGMA table_info(storage_targets)').all() as { name: string }[]
    const hasSftpPassword = columns.some((col) => col.name === 'sftp_password')
    if (!hasSftpPassword) {
      logger.info('Adding sftp_password column to storage_targets table...')
      db.exec('ALTER TABLE storage_targets ADD COLUMN sftp_password TEXT;')
    }

    // Create partial unique index on name for active storage targets
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_storage_targets_name_active
      ON storage_targets(name) WHERE deleted_at IS NULL;
    `)

    // Migrate backup_jobs table if it has the old triggered_by CHECK constraint
    const backupJobsSql = db
      .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='backup_jobs'")
      .get() as { sql: string } | undefined
    if (backupJobsSql && !backupJobsSql.sql.includes('scheduled')) {
      logger.info('Migrating backup_jobs table to add scheduled trigger...')
      db.transaction(() => {
        try {
          db.exec('PRAGMA foreign_keys = OFF;')

          db.exec(`
            CREATE TABLE backup_jobs_new (
              id TEXT PRIMARY KEY,
              app_id INTEGER NOT NULL,
              storage_target_id INTEGER NOT NULL,
              triggered_by TEXT NOT NULL CHECK(triggered_by IN ('manual', 'self', 'scheduled')),
              status TEXT NOT NULL CHECK(status IN ('triggered', 'in_progress', 'success', 'failed', 'rejected')),
              triggered_at TEXT NOT NULL,
              started_at TEXT,
              completed_at TEXT,
              bytes_uploaded INTEGER,
              duration_seconds REAL,
              error_message TEXT,
              callback_url TEXT,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL,
              FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE,
              FOREIGN KEY (storage_target_id) REFERENCES storage_targets(id) ON DELETE CASCADE
            );
          `)

          db.exec(`
            INSERT INTO backup_jobs_new (id, app_id, storage_target_id, triggered_by, status, triggered_at,
              started_at, completed_at, bytes_uploaded, duration_seconds, error_message, callback_url, created_at, updated_at)
            SELECT id, app_id, storage_target_id, triggered_by, status, triggered_at,
              started_at, completed_at, bytes_uploaded, duration_seconds, error_message, callback_url, created_at, updated_at
            FROM backup_jobs;
          `)

          db.exec('DROP TABLE backup_jobs;')
          db.exec('ALTER TABLE backup_jobs_new RENAME TO backup_jobs;')
        } finally {
          db.exec('PRAGMA foreign_keys = ON;')
        }
      })()
      logger.info('backup_jobs table migrated successfully')
    }

    // Create backup_jobs table
    db.exec(`
      CREATE TABLE IF NOT EXISTS backup_jobs (
        id TEXT PRIMARY KEY,
        app_id INTEGER NOT NULL,
        storage_target_id INTEGER NOT NULL,
        triggered_by TEXT NOT NULL CHECK(triggered_by IN ('manual', 'self', 'scheduled')),
        status TEXT NOT NULL CHECK(status IN ('triggered', 'in_progress', 'success', 'failed', 'rejected')),
        triggered_at TEXT NOT NULL,
        started_at TEXT,
        completed_at TEXT,
        bytes_uploaded INTEGER,
        duration_seconds REAL,
        error_message TEXT,
        callback_url TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE,
        FOREIGN KEY (storage_target_id) REFERENCES storage_targets(id) ON DELETE CASCADE
      );
    `)

    // Create index on app_id and triggered_at for efficient history queries
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_backup_jobs_app_triggered
      ON backup_jobs(app_id, triggered_at DESC);
    `)

    // Add file_name and file_path columns if missing
    const backupJobsColumns = db.prepare('PRAGMA table_info(backup_jobs)').all() as {
      name: string
    }[]
    const hasFileName = backupJobsColumns.some((col) => col.name === 'file_name')
    if (!hasFileName) {
      logger.info('Adding file_name column to backup_jobs table...')
      db.exec('ALTER TABLE backup_jobs ADD COLUMN file_name TEXT;')
    }
    const hasFilePath = backupJobsColumns.some((col) => col.name === 'file_path')
    if (!hasFilePath) {
      logger.info('Adding file_path column to backup_jobs table...')
      db.exec('ALTER TABLE backup_jobs ADD COLUMN file_path TEXT;')
    }

    // Create backup_file_verifications table
    db.exec(`
      CREATE TABLE IF NOT EXISTS backup_file_verifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        backup_job_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('success', 'failed')),
        verified_at TEXT NOT NULL,
        error_message TEXT,
        file_size_on_target INTEGER,
        verified_by TEXT NOT NULL CHECK(verified_by IN ('user', 'system')),
        FOREIGN KEY (backup_job_id) REFERENCES backup_jobs(id) ON DELETE CASCADE
      );
    `)

    // Create index on backup_job_id and verified_at for efficient queries
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_backup_verifications_job_time
      ON backup_file_verifications(backup_job_id, verified_at DESC);
    `)
    // Task & Project Manager tables
    db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        key TEXT NOT NULL UNIQUE,
        emoji TEXT NOT NULL DEFAULT '📦',
        overview_markdown TEXT NOT NULL DEFAULT '',
        task_seq INTEGER NOT NULL DEFAULT 0,
        archived_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS milestones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        target_date TEXT,
        state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'closed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS task_labels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        color TEXT NOT NULL CHECK (color IN ('gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red')),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        task_number INTEGER NOT NULL,
        title TEXT NOT NULL,
        description_markdown TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('backlog', 'todo', 'in_progress', 'testing', 'done')),
        priority TEXT NOT NULL DEFAULT 'none' CHECK (priority IN ('none', 'low', 'medium', 'high')),
        type TEXT NOT NULL DEFAULT 'feature' CHECK (type IN ('feature', 'bug', 'chore')),
        due_date TEXT,
        milestone_id INTEGER,
        link TEXT NOT NULL DEFAULT '',
        position INTEGER NOT NULL DEFAULT 0,
        archived_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (project_id, task_number),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (milestone_id) REFERENCES milestones(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS task_label_assignments (
        task_id INTEGER NOT NULL,
        label_id INTEGER NOT NULL,
        PRIMARY KEY (task_id, label_id),
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
        FOREIGN KEY (label_id) REFERENCES task_labels(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS subtasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        is_done INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
        position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );
    `)

    logger.info('SQLite database schema initialized successfully')
    migrateStorageSecrets()
  } catch (error) {
    logger.error('Failed to initialize database schema', error)
    throw error
  }
}

function migrateStorageSecrets(): void {
  try {
    logger.info('Checking for plaintext storage target credentials to encrypt...')
    const rows = db
      .prepare(
        `
        SELECT id, s3_access_key, s3_secret_key, sftp_private_key, sftp_password
        FROM storage_targets
        `,
      )
      .all() as Array<{
      id: number
      s3_access_key: string | null
      s3_secret_key: string | null
      sftp_private_key: string | null
      sftp_password: string | null
    }>

    db.transaction(() => {
      for (const row of rows) {
        const updates: Record<string, string> = {}
        const fields = [
          's3_access_key',
          's3_secret_key',
          'sftp_private_key',
          'sftp_password',
        ] as const

        for (const field of fields) {
          const val = row[field]
          if (val && typeof val === 'string' && val.trim() !== '') {
            if (!isEncrypted(val)) {
              updates[field] = encrypt(val, config.betterAuthSecret)
            }
          }
        }

        if (Object.keys(updates).length > 0) {
          const setClauses = Object.keys(updates)
            .map((field) => `${field} = ?`)
            .join(', ')
          const values: unknown[] = Object.values(updates)
          values.push(row.id)

          db.prepare(`UPDATE storage_targets SET ${setClauses} WHERE id = ?`).run(...values)
          logger.info(`Encrypted plaintext credentials for storage target ID ${row.id}`)
        }
      }
    })()
  } catch (error) {
    logger.error('Failed to migrate storage target secrets', error)
    throw error
  }
}

export async function runAuthMigrations(): Promise<void> {
  try {
    logger.info('Running Better Auth database migrations...')
    const { getMigrations } = await import('better-auth/db/migration')
    const { auth } = await import('./services/auth-service.js')

    const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options)
    if (toBeCreated.length > 0 || toBeAdded.length > 0) {
      logger.info(
        `Better Auth: creating ${toBeCreated.length} tables, adding ${toBeAdded.length} columns...`,
      )
      await runMigrations()
      logger.info('Better Auth migrations completed successfully')
    } else {
      logger.info('Better Auth database schema is up to date')
    }
  } catch (error) {
    logger.error('Failed to run Better Auth database migrations', error)
    throw error
  }
}

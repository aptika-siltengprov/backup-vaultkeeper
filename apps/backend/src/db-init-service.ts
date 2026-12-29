import { db } from './db.js'
import { logger } from './utils/logger.js'
import { config } from './config/index.js'
import { encrypt, isEncrypted } from './utils/encryption.js'
import { parseHttpsOrigin } from './modules/dependencies/index.js'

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

    // Create tags table
    db.exec(`
      CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL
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
        s3_public_endpoint TEXT,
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

    const hasS3PublicEndpoint = columns.some((col) => col.name === 's3_public_endpoint')
    if (!hasS3PublicEndpoint) {
      logger.info('Adding s3_public_endpoint column to storage_targets table...')
      db.exec('ALTER TABLE storage_targets ADD COLUMN s3_public_endpoint TEXT;')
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
              FOREIGN KEY (app_id) REFERENCES projects(id) ON DELETE CASCADE,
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
        app_id INTEGER,
        project_id INTEGER,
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
        FOREIGN KEY (app_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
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
    const hasLeaseExpiresAt = backupJobsColumns.some((col) => col.name === 'lease_expires_at')
    if (!hasLeaseExpiresAt) {
      logger.info('Adding lease_expires_at column to backup_jobs table...')
      db.exec('ALTER TABLE backup_jobs ADD COLUMN lease_expires_at TEXT;')
    }
    const hasSha256 = backupJobsColumns.some((col) => col.name === 'sha256')
    if (!hasSha256) {
      logger.info('Adding sha256 column to backup_jobs table...')
      db.exec('ALTER TABLE backup_jobs ADD COLUMN sha256 TEXT;')
    }
    const hasIdempotencyKey = backupJobsColumns.some((col) => col.name === 'idempotency_key')
    if (!hasIdempotencyKey) {
      logger.info('Adding idempotency_key column to backup_jobs table...')
      db.exec('ALTER TABLE backup_jobs ADD COLUMN idempotency_key TEXT;')
    }
    const hasFailureReason = backupJobsColumns.some((col) => col.name === 'failure_reason')
    if (!hasFailureReason) {
      logger.info('Adding failure_reason column to backup_jobs table...')
      db.exec('ALTER TABLE backup_jobs ADD COLUMN failure_reason TEXT;')
    }
    const hasProjectId = backupJobsColumns.some((col) => col.name === 'project_id')
    if (!hasProjectId) {
      logger.info('Adding project_id column to backup_jobs table...')
      db.exec('ALTER TABLE backup_jobs ADD COLUMN project_id INTEGER;')
    }

    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_backup_jobs_one_active_per_project
      ON backup_jobs(project_id)
      WHERE status IN ('triggered', 'in_progress') AND project_id IS NOT NULL;
    `)

    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_backup_jobs_project_idempotency_key
      ON backup_jobs(project_id, idempotency_key)
      WHERE idempotency_key IS NOT NULL AND project_id IS NOT NULL;
    `)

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

      CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_name_nocase ON projects(name COLLATE NOCASE);
    `)

    const projectCols = db.prepare('PRAGMA table_info(projects)').all() as Array<{ name: string }>
    const projectColNames = new Set(projectCols.map((c) => c.name))
    const projectNewCols: Array<[string, string]> = [
      ['description', 'TEXT'],
      ['logo_path', 'TEXT'],
      ['url', 'TEXT'],
      ['trigger_token_hash', 'TEXT'],
      ['trigger_token_encrypted', 'TEXT'],
      ['default_storage_target_id', 'INTEGER REFERENCES storage_targets(id)'],
      ['backup_schedule', 'TEXT'],
      ['verification_schedule', 'TEXT'],
      ['expected_backup_interval_hours', 'REAL'],
    ]
    for (const [col, def] of projectNewCols) {
      if (!projectColNames.has(col)) {
        db.exec(`ALTER TABLE projects ADD COLUMN ${col} ${def};`)
      }
    }

    // Backfill project_id from app_id wherever a matching project exists
    db.exec(`
      UPDATE backup_jobs
      SET project_id = app_id
      WHERE project_id IS NULL
        AND app_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM projects WHERE projects.id = backup_jobs.app_id);
    `)

    db.exec(`

      CREATE TABLE IF NOT EXISTS project_tags (
        project_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        PRIMARY KEY (project_id, tag_id),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS backup_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        label TEXT NOT NULL,
        key_hash TEXT UNIQUE NOT NULL,
        key_prefix TEXT NOT NULL,
        last_used_at TEXT,
        revoked_at TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS agent_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        label TEXT NOT NULL,
        key_hash TEXT UNIQUE NOT NULL,
        key_prefix TEXT NOT NULL,
        project_ids_json TEXT,
        rate_limit_max INTEGER,
        rate_limit_window_seconds INTEGER,
        expires_at TEXT NOT NULL,
        last_used_at TEXT,
        revoked_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_agent_keys_user_id ON agent_keys(user_id);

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

      CREATE TABLE IF NOT EXISTS task_comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER NOT NULL,
        author_user_id TEXT,
        author_name TEXT NOT NULL,
        agent_key_id INTEGER,
        agent_key_label TEXT,
        body_markdown TEXT NOT NULL CHECK (length(trim(body_markdown)) > 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
        FOREIGN KEY (agent_key_id) REFERENCES agent_keys(id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_task_comments_task_created_id
        ON task_comments (task_id, created_at, id);
    `)

    // ==========================================
    // Uptime Monitoring Schema
    // ==========================================
    logger.info('Initializing Uptime Monitoring SQLite schema...')

    // Organization: Services (linked to shared projects)
    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );
    `)

    // Monitors
    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_monitors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        service_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('http', 'tcp', 'dns', 'ssl')),
        state TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK(state IN ('UP', 'DEGRADED', 'DOWN', 'UNKNOWN', 'PAUSED')),
        critical INTEGER NOT NULL DEFAULT 1,
        environment TEXT,
        interval_seconds INTEGER NOT NULL DEFAULT 60,
        timeout_ms INTEGER NOT NULL DEFAULT 10000,
        retry_attempts INTEGER NOT NULL DEFAULT 1,
        retry_interval_ms INTEGER NOT NULL DEFAULT 5000,
        failure_threshold INTEGER NOT NULL DEFAULT 2,
        degraded_threshold_ms INTEGER,
        incident_on_degraded INTEGER NOT NULL DEFAULT 0,
        target_url TEXT,
        target_host TEXT,
        target_port INTEGER,
        http_method TEXT DEFAULT 'GET',
        http_headers_json TEXT,
        http_body TEXT,
        http_body_type TEXT DEFAULT 'none' CHECK(http_body_type IN ('none', 'json', 'raw')),
        http_accepted_status_codes TEXT DEFAULT '200-299',
        http_follow_redirects INTEGER NOT NULL DEFAULT 1,
        http_max_redirects INTEGER NOT NULL DEFAULT 10,
        http_verify_tls INTEGER NOT NULL DEFAULT 1,
        auth_type TEXT DEFAULT 'none' CHECK(auth_type IN ('none', 'bearer', 'api_key', 'basic')),
        auth_config_encrypted TEXT,
        assertions_json TEXT,
        dns_record_type TEXT DEFAULT 'A',
        dns_expected_value TEXT,
        ssl_warn_days INTEGER DEFAULT 14,
        consecutive_failures INTEGER NOT NULL DEFAULT 0,
        last_checked_at TEXT,
        last_response_time_ms REAL,
        ssl_expires_at TEXT,
        ssl_days_remaining INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (service_id) REFERENCES uptime_services(id) ON DELETE CASCADE
      );
    `)

    // Monitor-Tags (linked to shared tags)
    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_monitor_tags (
        monitor_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        PRIMARY KEY (monitor_id, tag_id),
        FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );
    `)

    // Durable Check Queue
    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_check_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        monitor_id INTEGER NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'running')),
        scheduled_at TEXT NOT NULL,
        leased_until TEXT,
        worker_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE
      );
    `)

    // Raw Execution Results (retained 14 days)
    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_check_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        monitor_id INTEGER NOT NULL,
        state TEXT NOT NULL CHECK(state IN ('UP', 'DEGRADED', 'DOWN')),
        status_code INTEGER,
        response_time_ms REAL,
        dns_time_ms REAL,
        tcp_time_ms REAL,
        tls_time_ms REAL,
        ttfb_ms REAL,
        response_size_bytes INTEGER,
        assertions_result_json TEXT,
        error_message TEXT,
        checked_at TEXT NOT NULL,
        FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE
      );
    `)

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_uptime_results_monitor_checked
      ON uptime_check_results(monitor_id, checked_at DESC);

      CREATE INDEX IF NOT EXISTS idx_uptime_results_checked_at
      ON uptime_check_results(checked_at);
    `)

    // Hourly Rollups (retained 1 year)
    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_hourly_metrics (
        monitor_id INTEGER NOT NULL,
        hour_bucket TEXT NOT NULL,
        total_checks INTEGER NOT NULL,
        up_checks INTEGER NOT NULL,
        degraded_checks INTEGER NOT NULL,
        down_checks INTEGER NOT NULL,
        uptime_pct REAL NOT NULL,
        min_response_ms REAL,
        max_response_ms REAL,
        avg_response_ms REAL,
        p95_response_ms REAL,
        PRIMARY KEY (monitor_id, hour_bucket),
        FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_uptime_hourly_hour_bucket
      ON uptime_hourly_metrics(hour_bucket);
    `)

    // Incidents & Timeline
    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_incidents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        monitor_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        severity TEXT NOT NULL DEFAULT 'down' CHECK(severity IN ('down', 'degraded')),
        status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'resolved')),
        source TEXT NOT NULL DEFAULT 'auto' CHECK(source IN ('auto', 'manual')),
        started_at TEXT NOT NULL,
        resolved_at TEXT,
        duration_seconds INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE
      );
    `)

    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_incident_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        incident_id INTEGER NOT NULL,
        event_type TEXT NOT NULL CHECK(event_type IN ('detected', 'opened', 'note', 'recovered', 'resolved')),
        message TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (incident_id) REFERENCES uptime_incidents(id) ON DELETE CASCADE
      );
    `)

    // Self-Monitoring Heartbeats
    db.exec(`
      CREATE TABLE IF NOT EXISTS uptime_system_heartbeats (
        component TEXT PRIMARY KEY CHECK(component IN ('scheduler', 'worker')),
        last_heartbeat_at TEXT NOT NULL,
        last_execution_at TEXT,
        metadata_json TEXT
      );

      CREATE TABLE IF NOT EXISTS project_pins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(user_id, project_id)
      );

      CREATE INDEX IF NOT EXISTS idx_project_pins_user_id ON project_pins(user_id);

      CREATE TABLE IF NOT EXISTS backup_job_multipart_uploads (
        id TEXT PRIMARY KEY,
        backup_job_id TEXT NOT NULL,
        s3_upload_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        file_path TEXT NOT NULL,
        object_key TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('open', 'completed', 'aborted')),
        etag TEXT,
        bytes_uploaded INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        aborted_at TEXT,
        FOREIGN KEY (backup_job_id) REFERENCES backup_jobs(id) ON DELETE CASCADE
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_backup_job_multipart_uploads_one_open_per_job
      ON backup_job_multipart_uploads(backup_job_id)
      WHERE status = 'open';

      CREATE TABLE IF NOT EXISTS process_heartbeats (
        process_name TEXT PRIMARY KEY,
        last_tick_at TEXT NOT NULL,
        last_tick_duration_ms INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'ok',
        updated_at TEXT NOT NULL,
        last_processed_minute INTEGER
      );

      CREATE TABLE IF NOT EXISTS backup_alert_state (
        project_id INTEGER NOT NULL,
        alert_type TEXT NOT NULL,
        last_sent_at TEXT NOT NULL,
        PRIMARY KEY (project_id, alert_type),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS git_credentials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL UNIQUE,
        username TEXT,
        token_encrypted TEXT NOT NULL,
        allowed_origin TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dependency_targets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        source_type TEXT NOT NULL CHECK (source_type IN ('local', 'git')),
        ecosystem TEXT NOT NULL CHECK (ecosystem IN ('node', 'go', 'php')),
        repo_url TEXT,
        branch TEXT,
        git_credential_id INTEGER,
        local_path TEXT,
        subpath TEXT,
        schedule TEXT NOT NULL DEFAULT 'daily' CHECK (schedule IN ('manual', 'daily', 'weekly')),
        last_scan_at TEXT,
        last_scan_status TEXT CHECK (last_scan_status IS NULL OR last_scan_status IN ('running', 'success', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (git_credential_id) REFERENCES git_credentials(id) ON DELETE RESTRICT
      );

      CREATE INDEX IF NOT EXISTS idx_dependency_targets_project_id
        ON dependency_targets(project_id);

      CREATE TABLE IF NOT EXISTS dependency_scans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        target_id INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('running', 'success', 'failed')),
        trigger_type TEXT NOT NULL CHECK (trigger_type IN ('manual', 'scheduled')),
        commit_sha TEXT,
        lockfile_type TEXT,
        total_packages INTEGER NOT NULL DEFAULT 0,
        direct_packages INTEGER NOT NULL DEFAULT 0,
        outdated_major INTEGER NOT NULL DEFAULT 0,
        outdated_minor INTEGER NOT NULL DEFAULT 0,
        outdated_patch INTEGER NOT NULL DEFAULT 0,
        vuln_critical INTEGER NOT NULL DEFAULT 0,
        vuln_high INTEGER NOT NULL DEFAULT 0,
        vuln_medium INTEGER NOT NULL DEFAULT 0,
        vuln_low INTEGER NOT NULL DEFAULT 0,
        vuln_unknown INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        FOREIGN KEY (target_id) REFERENCES dependency_targets(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_dependency_scans_target_id
        ON dependency_scans(target_id, id DESC);

      CREATE TABLE IF NOT EXISTS dependency_packages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        target_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        current_version TEXT NOT NULL,
        latest_version TEXT,
        update_type TEXT NOT NULL DEFAULT 'none' CHECK (update_type IN ('none', 'patch', 'minor', 'major')),
        is_direct INTEGER NOT NULL DEFAULT 0,
        is_dev INTEGER NOT NULL DEFAULT 0,
        ecosystem TEXT NOT NULL CHECK (ecosystem IN ('node', 'go', 'php')),
        FOREIGN KEY (target_id) REFERENCES dependency_targets(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_dependency_packages_target_id
        ON dependency_packages(target_id);

      CREATE TABLE IF NOT EXISTS dependency_vulnerabilities (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        target_id INTEGER NOT NULL,
        package_name TEXT NOT NULL,
        installed_version TEXT NOT NULL,
        advisory_id TEXT NOT NULL,
        aliases_json TEXT NOT NULL DEFAULT '[]',
        severity TEXT NOT NULL DEFAULT 'unknown' CHECK (severity IN ('critical', 'high', 'medium', 'low', 'unknown')),
        fixed_version TEXT,
        summary TEXT,
        reference_url TEXT,
        FOREIGN KEY (target_id) REFERENCES dependency_targets(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_dependency_vulnerabilities_target_id
        ON dependency_vulnerabilities(target_id);
    `)

    const heartbeatCols = (
      db.prepare('PRAGMA table_info(process_heartbeats)').all() as Array<{ name: string }>
    ).map((c) => c.name)
    if (!heartbeatCols.includes('last_processed_minute')) {
      db.exec('ALTER TABLE process_heartbeats ADD COLUMN last_processed_minute INTEGER')
    }

    const dependencyScanCols = (
      db.prepare('PRAGMA table_info(dependency_scans)').all() as Array<{ name: string }>
    ).map((c) => c.name)
    if (!dependencyScanCols.includes('vuln_unknown')) {
      db.exec('ALTER TABLE dependency_scans ADD COLUMN vuln_unknown INTEGER NOT NULL DEFAULT 0')
    }

    const gitCredentialCols = (
      db.prepare('PRAGMA table_info(git_credentials)').all() as Array<{ name: string }>
    ).map((c) => c.name)
    if (!gitCredentialCols.includes('allowed_origin')) {
      db.exec('ALTER TABLE git_credentials ADD COLUMN allowed_origin TEXT')
    }
    backfillGitCredentialAllowedOrigins()

    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_dependency_scans_running_target
        ON dependency_scans(target_id)
        WHERE status = 'running';
    `)

    logger.info('SQLite database schema initialized successfully')
    migrateStorageSecrets()
  } catch (error) {
    logger.error('Failed to initialize database schema', error)
    throw error
  }
}

function backfillGitCredentialAllowedOrigins(): void {
  const unbound = db
    .prepare('SELECT id FROM git_credentials WHERE allowed_origin IS NULL')
    .all() as Array<{ id: number }>
  if (unbound.length === 0) return

  const selectTargets = db.prepare(
    'SELECT repo_url FROM dependency_targets WHERE git_credential_id = ?',
  )
  const updateOrigin = db.prepare('UPDATE git_credentials SET allowed_origin = ? WHERE id = ?')

  let updated = 0
  for (const cred of unbound) {
    const targets = selectTargets.all(cred.id) as Array<{ repo_url: string | null }>
    if (targets.length === 0) continue

    const origins = new Set<string>()
    let valid = true
    for (const target of targets) {
      const origin = parseHttpsOrigin(target.repo_url)
      if (!origin) {
        valid = false
        break
      }
      origins.add(origin)
    }

    if (valid && origins.size === 1) {
      const [origin] = origins
      updateOrigin.run(origin, cred.id)
      updated += 1
    }
  }

  if (updated > 0) {
    logger.info(`Backfilled allowed_origin for ${updated} legacy git credential(s)`)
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
    const { auth } = await import('./platform/index.js')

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

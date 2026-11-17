export interface SeedAppDef {
  name: string
  key: string
  emoji: string
  url: string
  description: string
  status: 'active' | 'inactive'
  targetKey: 's3' | 'sftp' | 'local' | 'r2'
  backupSchedule: string
  verificationSchedule: string
  tags: string[]
}

export interface SeedAppKeyDef {
  appIndex: number
  label: string
  lastUsedHours?: number
  revoked?: boolean
}

export const APPS_FIXTURES: SeedAppDef[] = [
  {
    name: 'PostgreSQL Production Cluster',
    key: 'PGDB',
    emoji: '🐘',
    url: 'https://db.internal.meeatwork.com',
    description: 'Primary relational database cluster powering all core business services',
    status: 'active',
    targetKey: 's3',
    backupSchedule: '0 2 * * *',
    verificationSchedule: '0 4 * * 0',
    tags: ['production', 'database', 'critical'],
  },
  {
    name: 'Nextcloud Workspace',
    key: 'NCLD',
    emoji: '☁️',
    url: 'https://cloud.meeatwork.com',
    description: 'Internal file sharing, documents sync, and calendar server',
    status: 'active',
    targetKey: 'sftp',
    backupSchedule: '30 2 * * *',
    verificationSchedule: '0 5 * * 0',
    tags: ['self-hosted', 'production'],
  },
  {
    name: 'GitLab CE Enterprise',
    key: 'GITL',
    emoji: '🦊',
    url: 'https://git.internal.meeatwork.com',
    description: 'Self-hosted source code repositories, CI/CD runners, and package registry',
    status: 'active',
    targetKey: 's3',
    backupSchedule: '0 1 * * *',
    verificationSchedule: '0 3 * * 1',
    tags: ['development', 'critical', 'git'],
  },
  {
    name: 'Gitea Mirror & Packages',
    key: 'GITE',
    emoji: '🍵',
    url: 'https://gitea.internal.meeatwork.com',
    description: 'Lightweight internal git mirrors and container registry cache',
    status: 'active',
    targetKey: 'local',
    backupSchedule: '0 3 * * *',
    verificationSchedule: '0 6 * * 0',
    tags: ['self-hosted', 'git'],
  },
  {
    name: 'Grafana & Prometheus',
    key: 'GRAF',
    emoji: '📊',
    url: 'https://metrics.internal.meeatwork.com',
    description: 'Cluster metrics time-series snapshots and operational dashboards',
    status: 'active',
    targetKey: 'r2',
    backupSchedule: '0 4 * * *',
    verificationSchedule: '0 7 * * 0',
    tags: ['monitoring', 'production'],
  },
  {
    name: 'Vaultwarden Password Vault',
    key: 'VLTD',
    emoji: '🔐',
    url: 'https://vault.internal.meeatwork.com',
    description: 'Encrypted organization password manager and security credentials vault',
    status: 'active',
    targetKey: 'sftp',
    backupSchedule: '0 */6 * * *',
    verificationSchedule: '0 0 * * *',
    tags: ['security', 'critical', 'production'],
  },
  {
    name: 'Staging API Microservices',
    key: 'STAG',
    emoji: '🧪',
    url: 'https://api.staging.meeatwork.com',
    description: 'Pre-production test environment and ephemeral preview databases',
    status: 'inactive',
    targetKey: 'local',
    backupSchedule: '0 5 * * *',
    verificationSchedule: '0 6 * * 0',
    tags: ['database'],
  },
]

export const APP_KEYS_FIXTURES: SeedAppKeyDef[] = [
  {
    appIndex: 0,
    label: 'Production DB Backup Daemon',
    lastUsedHours: 2,
    revoked: false,
  },
  {
    appIndex: 0,
    label: 'CI/CD Schema Test Runner',
    lastUsedHours: 48,
    revoked: false,
  },
  {
    appIndex: 1,
    label: 'Nextcloud Nightly Cron Agent',
    lastUsedHours: 3,
    revoked: false,
  },
  {
    appIndex: 2,
    label: 'GitLab Kubernetes Agent Key',
    lastUsedHours: 1,
    revoked: false,
  },
  {
    appIndex: 2,
    label: 'Deprecated Runner Token v1',
    lastUsedHours: 24 * 20,
    revoked: true,
  },
  {
    appIndex: 3,
    label: 'Gitea Mirror Webhook Key',
    lastUsedHours: 8,
    revoked: false,
  },
  {
    appIndex: 4,
    label: 'Prometheus Snapshot Push Token',
    lastUsedHours: 4,
    revoked: false,
  },
  {
    appIndex: 5,
    label: 'Vaultwarden Security Audit Worker',
    lastUsedHours: 24 * 10,
    revoked: true,
  },
]

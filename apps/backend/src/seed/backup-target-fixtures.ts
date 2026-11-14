import { encrypt } from '../utils/encryption.js'
import { subHours } from './types.js'

export interface StorageTargetDef {
  name: string
  type: string
  status: string
  description: string
  createdAtHoursAgo: number
  updatedAtHoursAgo?: number
  s3Endpoint: string | null
  s3Region: string | null
  s3Bucket: string | null
  s3AccessKeyRaw: string | null
  s3SecretKeyRaw: string | null
  s3Path: string | null
  localPath: string | null
  sftpHost: string | null
  sftpPort: number | null
  sftpUsername: string | null
  sftpPasswordRaw: string | null
  sftpPath: string | null
}

export const TARGET_DEFINITIONS: Record<
  's3' | 'sftp' | 'local' | 'r2' | 'wasabi',
  StorageTargetDef
> = {
  s3: {
    name: 'AWS S3 Primary Backups',
    type: 's3',
    status: 'active',
    description: 'Primary production S3 bucket hosted in eu-central-1 Frankfurt',
    createdAtHoursAgo: 24 * 60,
    s3Endpoint: 'https://s3.eu-central-1.amazonaws.com',
    s3Region: 'eu-central-1',
    s3Bucket: 'meeatwork-prod-backups',
    s3AccessKeyRaw: 'AKIAIOSFODNN7EXAMPLE',
    s3SecretKeyRaw: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    s3Path: 'databases/',
    localPath: null,
    sftpHost: null,
    sftpPort: null,
    sftpUsername: null,
    sftpPasswordRaw: null,
    sftpPath: null,
  },
  sftp: {
    name: 'Offsite Hetzner StorageBox',
    type: 'sftp',
    status: 'active',
    description: 'Offsite disaster recovery SFTP storage box (Hetzner FSN1)',
    createdAtHoursAgo: 24 * 45,
    s3Endpoint: null,
    s3Region: null,
    s3Bucket: null,
    s3AccessKeyRaw: null,
    s3SecretKeyRaw: null,
    s3Path: null,
    localPath: null,
    sftpHost: 'backup.storagebox.hetzner.com',
    sftpPort: 22,
    sftpUsername: 'u328190',
    sftpPasswordRaw: 'sftp_mock_vault_pass_2026!',
    sftpPath: '/home/backups/archive',
  },
  local: {
    name: 'Local NVMe Fast Snapshots',
    type: 'local',
    status: 'active',
    description: 'High-speed local NVMe mount for hourly incremental snapshots',
    createdAtHoursAgo: 24 * 30,
    s3Endpoint: null,
    s3Region: null,
    s3Bucket: null,
    s3AccessKeyRaw: null,
    s3SecretKeyRaw: null,
    s3Path: null,
    localPath: '/mnt/storage/meeatwork-snapshots',
    sftpHost: null,
    sftpPort: null,
    sftpUsername: null,
    sftpPasswordRaw: null,
    sftpPath: null,
  },
  r2: {
    name: 'Cloudflare R2 Cold Archive',
    type: 's3',
    status: 'active',
    description: 'Zero-egress object storage for long-term monthly compliance archives',
    createdAtHoursAgo: 24 * 20,
    s3Endpoint: 'https://r2-customer-id.r2.cloudflarestorage.com',
    s3Region: 'auto',
    s3Bucket: 'meeatwork-cold-archive',
    s3AccessKeyRaw: 'R2ACCESSKEYIDEXAMPLE99',
    s3SecretKeyRaw: 'r2SecretKeyExampleWithHighEntropyHashToken',
    s3Path: 'cold-vault/',
    localPath: null,
    sftpHost: null,
    sftpPort: null,
    sftpUsername: null,
    sftpPasswordRaw: null,
    sftpPath: null,
  },
  wasabi: {
    name: 'Legacy Wasabi Vault (Deprecated)',
    type: 's3',
    status: 'inactive',
    description: 'Decommissioned legacy storage target kept for audit trail',
    createdAtHoursAgo: 24 * 120,
    updatedAtHoursAgo: 24 * 15,
    s3Endpoint: 'https://s3.wasabisys.com',
    s3Region: 'eu-central-1',
    s3Bucket: 'legacy-meeatwork-vault',
    s3AccessKeyRaw: 'WASABIACCESSKEYEX',
    s3SecretKeyRaw: 'wasabiSecretKeyWithHighEntropySaltString',
    s3Path: 'legacy-archives/',
    localPath: null,
    sftpHost: null,
    sftpPort: null,
    sftpUsername: null,
    sftpPasswordRaw: null,
    sftpPath: null,
  },
}

export function insertTargetRecord(
  stmt: { run: (...args: unknown[]) => { lastInsertRowid: number | bigint } },
  def: StorageTargetDef,
  now: Date,
  secretKey: string,
): number {
  const nowIso = now.toISOString()
  return Number(
    stmt.run(
      def.name,
      def.type,
      def.status,
      def.description,
      subHours(now, def.createdAtHoursAgo).toISOString(),
      def.updatedAtHoursAgo ? subHours(now, def.updatedAtHoursAgo).toISOString() : nowIso,
      def.s3Endpoint,
      def.s3Region,
      def.s3Bucket,
      def.s3AccessKeyRaw ? encrypt(def.s3AccessKeyRaw, secretKey) : null,
      def.s3SecretKeyRaw ? encrypt(def.s3SecretKeyRaw, secretKey) : null,
      def.s3Path,
      def.localPath,
      def.sftpHost,
      def.sftpPort,
      def.sftpUsername,
      def.sftpPasswordRaw ? encrypt(def.sftpPasswordRaw, secretKey) : null,
      def.sftpPath,
    ).lastInsertRowid,
  )
}

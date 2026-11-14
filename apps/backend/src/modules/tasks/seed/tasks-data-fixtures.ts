export interface SeedTaskFixtureDef {
  projectIndex: number // 0: INFRA, 1: SEC, 2: DEV
  taskNum: number
  title: string
  desc: string
  status: 'backlog' | 'todo' | 'in_progress' | 'testing' | 'done'
  priority: 'none' | 'low' | 'medium' | 'high'
  type: 'feature' | 'bug' | 'chore'
  dueDaysDelta: number | null // null or delta from todayCal
  milestoneIndex: number | null // index into milestone list for that project or null
  labels: string[]
  subtasks?: Array<{ title: string; done: boolean }>
}

export const INFRA_SEC_TASKS_FIXTURES: SeedTaskFixtureDef[] = [
  // INFRA Tasks (proj 0)
  {
    projectIndex: 0,
    taskNum: 1,
    title: 'Configure automated S3 lifecycle policy for 90-day cold transition',
    desc: 'Define bucket lifecycle rules to transition PostgreSQL full dumps older than 90 days to Glacier Flexible Retrieval.',
    status: 'in_progress',
    priority: 'high',
    type: 'feature',
    dueDaysDelta: 0, // Due TODAY
    milestoneIndex: 0, // mInfraQ4Id
    labels: ['DevOps', 'Feature'],
    subtasks: [
      { title: 'Draft Terraform S3 lifecycle configuration', done: true },
      { title: 'Apply staging lifecycle rules and verify dry-run', done: true },
      { title: 'Execute production plan with audit log', done: false },
    ],
  },
  {
    projectIndex: 0,
    taskNum: 2,
    title: 'Fix transient SFTP timeout on large nextcloud archive upload',
    desc: 'Occasional connection reset by peer when uploading files >10GB. Tune ssh2 keepalive and socket buffer size.',
    status: 'in_progress',
    priority: 'high',
    type: 'bug',
    dueDaysDelta: -2, // OVERDUE
    milestoneIndex: 0, // mInfraQ4Id
    labels: ['Bug', 'Performance', 'DevOps'],
    subtasks: [
      { title: 'Reproduce with 12GB synthetic archive', done: true },
      { title: 'Implement client-side chunk streaming retry', done: false },
    ],
  },
  {
    projectIndex: 0,
    taskNum: 3,
    title: 'Conduct quarterly disaster recovery restore drill',
    desc: 'Simulate complete loss of primary database and restore into isolated staging cluster from offsite Hetzner StorageBox.',
    status: 'todo',
    priority: 'high',
    type: 'chore',
    dueDaysDelta: 5,
    milestoneIndex: 1, // mInfraDrId
    labels: ['DevOps', 'Security'],
  },
  {
    projectIndex: 0,
    taskNum: 4,
    title: 'Evaluate NVMe local snapshot compression with zstd level 3',
    desc: 'Benchmark compression ratio and CPU overhead for local filesystem snapshots.',
    status: 'backlog',
    priority: 'low',
    type: 'feature',
    dueDaysDelta: null,
    milestoneIndex: null,
    labels: ['Performance'],
  },
  {
    projectIndex: 0,
    taskNum: 5,
    title: 'Upgrade ssh2 library to patched version',
    desc: 'Security patch addressing SFTP connection packet reassembly.',
    status: 'done',
    priority: 'medium',
    type: 'chore',
    dueDaysDelta: -10,
    milestoneIndex: 0,
    labels: ['Security', 'DevOps'],
  },
  {
    projectIndex: 0,
    taskNum: 6,
    title: 'Add webhook notification alert on backup failure to Discord/Slack',
    desc: 'Broadcast webhook payload to DevOps alerting channel when backup job state transitions to failed or rejected.',
    status: 'testing',
    priority: 'medium',
    type: 'feature',
    dueDaysDelta: 3,
    milestoneIndex: 0,
    labels: ['Feature', 'DevOps'],
  },
  {
    projectIndex: 0,
    taskNum: 7,
    title: 'Audit storage targets disk usage and capacity warnings',
    desc: 'Implement periodic target capacity queries and UI warning indicators when storage utilization exceeds 85%.',
    status: 'todo',
    priority: 'medium',
    type: 'feature',
    dueDaysDelta: 12,
    milestoneIndex: 0,
    labels: ['Feature', 'UI/UX'],
  },
  {
    projectIndex: 0,
    taskNum: 8,
    title: 'Setup multi-region replication for S3 primary bucket',
    desc: 'Cross-region replication from Frankfurt to Stockholm for failover resilience.',
    status: 'backlog',
    priority: 'none',
    type: 'feature',
    dueDaysDelta: null,
    milestoneIndex: null,
    labels: ['DevOps'],
  },

  // SEC Tasks (proj 1)
  {
    projectIndex: 1,
    taskNum: 1,
    title: 'Rotate master AES-256 encryption keys for storage secrets',
    desc: 'Run secret re-encryption routine for all stored S3 access keys and SFTP passwords.',
    status: 'in_progress',
    priority: 'high',
    type: 'chore',
    dueDaysDelta: -1, // OVERDUE
    milestoneIndex: 3, // mSecAuditId
    labels: ['Security', 'DevOps'],
    subtasks: [
      { title: 'Create encrypted backup of current auth.db', done: true },
      { title: 'Execute in-place migration dry-run', done: true },
      { title: 'Verify credential decryption through test suite', done: false },
    ],
  },
  {
    projectIndex: 1,
    taskNum: 2,
    title: 'Enforce strict TLS 1.3 on all S3 client endpoints',
    desc: 'Disallow TLS 1.0 and 1.1 handshakes in AWS SDK client configuration.',
    status: 'done',
    priority: 'high',
    type: 'chore',
    dueDaysDelta: -5,
    milestoneIndex: 3,
    labels: ['Security'],
  },
  {
    projectIndex: 1,
    taskNum: 3,
    title: 'Compile annual SOC2 backup integrity audit report',
    desc: 'Collate verification pass rates, job execution logs, and encryption verification certificates for auditor submission.',
    status: 'todo',
    priority: 'high',
    type: 'chore',
    dueDaysDelta: 4,
    milestoneIndex: 3,
    labels: ['Documentation', 'Security'],
  },
  {
    projectIndex: 1,
    taskNum: 4,
    title: 'Audit App Key prefix entropy and rate limiting',
    desc: 'Verify that brute force attempts against key_prefix cannot leak token space.',
    status: 'done',
    priority: 'medium',
    type: 'chore',
    dueDaysDelta: -14,
    milestoneIndex: 3,
    labels: ['Security'],
  },
  {
    projectIndex: 1,
    taskNum: 5,
    title: 'Implement SSRF guard domain whitelist override',
    desc: 'Allow operator to whitelist specific internal CIDR ranges for on-premise webhook callbacks.',
    status: 'testing',
    priority: 'medium',
    type: 'feature',
    dueDaysDelta: 2,
    milestoneIndex: null,
    labels: ['Security', 'Feature'],
  },
  {
    projectIndex: 1,
    taskNum: 6,
    title: 'Penetration testing on trigger token verification timing',
    desc: 'Ensure crypto timing-safe comparison on trigger tokens to prevent side-channel leaks.',
    status: 'done',
    priority: 'low',
    type: 'chore',
    dueDaysDelta: -25,
    milestoneIndex: 4, // Q2 Key Rotation
    labels: ['Security'],
  },
  {
    projectIndex: 1,
    taskNum: 7,
    title: 'Automatic secrets zeroing in worker process memory',
    desc: 'Explicit Buffer.fill(0) after decrypting storage target keys in worker memory space.',
    status: 'backlog',
    priority: 'low',
    type: 'chore',
    dueDaysDelta: null,
    milestoneIndex: null,
    labels: ['Security'],
  },
]

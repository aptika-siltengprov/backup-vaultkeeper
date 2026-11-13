import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { addDaysUtc, subHours } from '../../../seed/types.js'

export function seedTasksDomain(
  now: Date = new Date(),
  nowIso: string = now.toISOString(),
  todayCal: string = nowIso.slice(0, 10),
): void {
  logger.info('Seeding project management (projects, milestones, tasks)...')

  const insertProject = db.prepare(`
    INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const pInfraId = Number(
    insertProject.run(
      'Core Infrastructure & Reliability',
      'INFRA',
      '🏗️',
      '# Core Infrastructure & SRE\n\nOrchestration, high-availability storage targets, automated backup testing, and cluster node lifecycle.',
      12,
      null,
      subHours(now, 24 * 45).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const pSecId = Number(
    insertProject.run(
      'Security Hardening & Compliance',
      'SEC',
      '🔐',
      '# Security Hardening & Zero-Trust\n\nCredential rotation, TLS cipher suite enforcement, SSRF protections, and encrypted backups audit.',
      8,
      null,
      subHours(now, 24 * 30).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const pDevId = Number(
    insertProject.run(
      'Developer Tooling & Platform',
      'DEV',
      '⚡',
      '# Developer Platform & Experience\n\nLocal development seeds, test harnesses, CI pipelines, and developer CLI utilities.',
      10,
      null,
      subHours(now, 24 * 20).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  // 1 Archived project to test archived project filters
  insertProject.run(
    'Legacy Microservices Migration',
    'LEGACY',
    '🏛️',
    'Completed monolith decommission and microservices cutover.',
    6,
    subHours(now, 24 * 10).toISOString(),
    subHours(now, 24 * 180).toISOString(),
    subHours(now, 24 * 10).toISOString(),
  )

  // Milestones (5 milestones: 3 open, 2 closed)
  const insertMilestone = db.prepare(`
    INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  const mInfraQ4Id = Number(
    insertMilestone.run(
      pInfraId,
      'Q4 HA Storage Migration',
      addDaysUtc(todayCal, 14),
      'open',
      subHours(now, 24 * 20).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const mInfraDrId = Number(
    insertMilestone.run(
      pInfraId,
      'Automated Disaster Recovery Drill',
      addDaysUtc(todayCal, 30),
      'open',
      subHours(now, 24 * 10).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  insertMilestone.run(
    pInfraId,
    'Q3 StorageBox Cutover',
    addDaysUtc(todayCal, -45),
    'closed',
    subHours(now, 24 * 90).toISOString(),
    subHours(now, 24 * 40).toISOString(),
  )

  const mSecAuditId = Number(
    insertMilestone.run(
      pSecId,
      'Annual SOC2 / ISO27001 Backup Audit',
      addDaysUtc(todayCal, 21),
      'open',
      subHours(now, 24 * 15).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  insertMilestone.run(
    pSecId,
    'Q2 Key Rotation & Secrets Scrub',
    addDaysUtc(todayCal, -60),
    'closed',
    subHours(now, 24 * 120).toISOString(),
    subHours(now, 24 * 55).toISOString(),
  )

  // Task Labels (8 labels matching the exact allowed color enum)
  const insertTaskLabel = db.prepare(`
    INSERT INTO task_labels (name, color, created_at) VALUES (?, ?, ?)
  `)
  const labelsData: Array<{
    name: string
    color: 'gray' | 'brown' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'red'
  }> = [
    { name: 'Bug', color: 'red' },
    { name: 'Feature', color: 'blue' },
    { name: 'Security', color: 'purple' },
    { name: 'DevOps', color: 'green' },
    { name: 'Documentation', color: 'yellow' },
    { name: 'Performance', color: 'orange' },
    { name: 'Database', color: 'brown' },
    { name: 'UI/UX', color: 'pink' },
  ]
  const labelIdMap: Record<string, number> = {}
  for (const l of labelsData) {
    labelIdMap[l.name] = Number(insertTaskLabel.run(l.name, l.color, nowIso).lastInsertRowid)
  }

  // Tasks (26 tasks across states, priorities, types, and due dates)
  const insertTask = db.prepare(`
    INSERT INTO tasks (
      project_id, task_number, title, description_markdown,
      status, priority, type, due_date, milestone_id, link, position,
      archived_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertSubtask = db.prepare(`
    INSERT INTO subtasks (task_id, title, is_done, position, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  const insertTaskLabelAssign = db.prepare(`
    INSERT INTO task_label_assignments (task_id, label_id) VALUES (?, ?)
  `)

  interface SeedTaskDef {
    projectId: number
    taskNum: number
    title: string
    desc: string
    status: 'backlog' | 'todo' | 'in_progress' | 'testing' | 'done'
    priority: 'none' | 'low' | 'medium' | 'high'
    type: 'feature' | 'bug' | 'chore'
    dueDate: string | null
    milestoneId: number | null
    labels: string[]
    subtasks?: Array<{ title: string; done: boolean }>
  }

  const tasksToSeed: SeedTaskDef[] = [
    // INFRA Tasks
    {
      projectId: pInfraId,
      taskNum: 1,
      title: 'Configure automated S3 lifecycle policy for 90-day cold transition',
      desc: 'Define bucket lifecycle rules to transition PostgreSQL full dumps older than 90 days to Glacier Flexible Retrieval.',
      status: 'in_progress',
      priority: 'high',
      type: 'feature',
      dueDate: todayCal, // Due TODAY -> tests My Focus "dueNext7Days"
      milestoneId: mInfraQ4Id,
      labels: ['DevOps', 'Feature'],
      subtasks: [
        { title: 'Draft Terraform S3 lifecycle configuration', done: true },
        { title: 'Apply staging lifecycle rules and verify dry-run', done: true },
        { title: 'Execute production plan with audit log', done: false },
      ],
    },
    {
      projectId: pInfraId,
      taskNum: 2,
      title: 'Fix transient SFTP timeout on large nextcloud archive upload',
      desc: 'Occasional connection reset by peer when uploading files >10GB. Tune ssh2 keepalive and socket buffer size.',
      status: 'in_progress',
      priority: 'high',
      type: 'bug',
      dueDate: addDaysUtc(todayCal, -2), // OVERDUE -> tests My Focus "overdue" alert!
      milestoneId: mInfraQ4Id,
      labels: ['Bug', 'Performance', 'DevOps'],
      subtasks: [
        { title: 'Reproduce with 12GB synthetic archive', done: true },
        { title: 'Implement client-side chunk streaming retry', done: false },
      ],
    },
    {
      projectId: pInfraId,
      taskNum: 3,
      title: 'Conduct quarterly disaster recovery restore drill',
      desc: 'Simulate complete loss of primary database and restore into isolated staging cluster from offsite Hetzner StorageBox.',
      status: 'todo',
      priority: 'high',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, 5), // Next 7 days
      milestoneId: mInfraDrId,
      labels: ['DevOps', 'Security'],
    },
    {
      projectId: pInfraId,
      taskNum: 4,
      title: 'Evaluate NVMe local snapshot compression with zstd level 3',
      desc: 'Benchmark compression ratio and CPU overhead for local filesystem snapshots.',
      status: 'backlog',
      priority: 'low',
      type: 'feature',
      dueDate: null,
      milestoneId: null,
      labels: ['Performance'],
    },
    {
      projectId: pInfraId,
      taskNum: 5,
      title: 'Upgrade ssh2 library to patched version',
      desc: 'Security patch addressing SFTP connection packet reassembly.',
      status: 'done',
      priority: 'medium',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, -10),
      milestoneId: mInfraQ4Id,
      labels: ['Security', 'DevOps'],
    },
    {
      projectId: pInfraId,
      taskNum: 6,
      title: 'Add webhook notification alert on backup failure to Discord/Slack',
      desc: 'Broadcast webhook payload to DevOps alerting channel when backup job state transitions to failed or rejected.',
      status: 'testing',
      priority: 'medium',
      type: 'feature',
      dueDate: addDaysUtc(todayCal, 3), // Next 7 days
      milestoneId: mInfraQ4Id,
      labels: ['Feature', 'DevOps'],
    },
    {
      projectId: pInfraId,
      taskNum: 7,
      title: 'Audit storage targets disk usage and capacity warnings',
      desc: 'Implement periodic target capacity queries and UI warning indicators when storage utilization exceeds 85%.',
      status: 'todo',
      priority: 'medium',
      type: 'feature',
      dueDate: addDaysUtc(todayCal, 12),
      milestoneId: mInfraQ4Id,
      labels: ['Feature', 'UI/UX'],
    },
    {
      projectId: pInfraId,
      taskNum: 8,
      title: 'Setup multi-region replication for S3 primary bucket',
      desc: 'Cross-region replication from Frankfurt to Stockholm for failover resilience.',
      status: 'backlog',
      priority: 'none',
      type: 'feature',
      dueDate: null,
      milestoneId: null,
      labels: ['DevOps'],
    },

    // SEC Tasks
    {
      projectId: pSecId,
      taskNum: 1,
      title: 'Rotate master AES-256 encryption keys for storage secrets',
      desc: 'Run secret re-encryption routine for all stored S3 access keys and SFTP passwords.',
      status: 'in_progress',
      priority: 'high',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, -1), // OVERDUE -> tests My Focus "overdue"
      milestoneId: mSecAuditId,
      labels: ['Security', 'DevOps'],
      subtasks: [
        { title: 'Create encrypted backup of current auth.db', done: true },
        { title: 'Execute in-place migration dry-run', done: true },
        { title: 'Verify credential decryption through test suite', done: false },
      ],
    },
    {
      projectId: pSecId,
      taskNum: 2,
      title: 'Enforce strict TLS 1.3 on all S3 client endpoints',
      desc: 'Disallow TLS 1.0 and 1.1 handshakes in AWS SDK client configuration.',
      status: 'done',
      priority: 'high',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, -5),
      milestoneId: mSecAuditId,
      labels: ['Security'],
    },
    {
      projectId: pSecId,
      taskNum: 3,
      title: 'Compile annual SOC2 backup integrity audit report',
      desc: 'Collate verification pass rates, job execution logs, and encryption verification certificates for auditor submission.',
      status: 'todo',
      priority: 'high',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, 4), // Next 7 days
      milestoneId: mSecAuditId,
      labels: ['Documentation', 'Security'],
    },
    {
      projectId: pSecId,
      taskNum: 4,
      title: 'Audit App Key prefix entropy and rate limiting',
      desc: 'Verify that brute force attempts against key_prefix cannot leak token space.',
      status: 'done',
      priority: 'medium',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, -14),
      milestoneId: mSecAuditId,
      labels: ['Security'],
    },
    {
      projectId: pSecId,
      taskNum: 5,
      title: 'Implement SSRF guard domain whitelist override',
      desc: 'Allow operator to whitelist specific internal CIDR ranges for on-premise webhook callbacks.',
      status: 'testing',
      priority: 'medium',
      type: 'feature',
      dueDate: addDaysUtc(todayCal, 2), // Next 7 days
      milestoneId: null,
      labels: ['Security', 'Feature'],
    },
    {
      projectId: pSecId,
      taskNum: 6,
      title: 'Implement automatic revocation of unused App Keys after 90 days',
      desc: 'Background cron job to flag stale keys with revoked_at timestamp.',
      status: 'backlog',
      priority: 'low',
      type: 'feature',
      dueDate: null,
      milestoneId: null,
      labels: ['Security'],
    },

    // DEV Tasks
    {
      projectId: pDevId,
      taskNum: 1,
      title: 'Build production mock data seeder with realistic entities',
      desc: 'Create idempotent, comprehensive seeder script generating storage targets, apps, backup jobs, projects, tasks, and uptime monitors.',
      status: 'in_progress',
      priority: 'high',
      type: 'feature',
      dueDate: todayCal, // Due TODAY
      milestoneId: null,
      labels: ['Feature', 'DevOps'],
      subtasks: [
        { title: 'Plan entity volume and domain distribution', done: true },
        { title: 'Implement prod-seed-service.ts', done: true },
        { title: 'Add CLI script and integration tests', done: false },
      ],
    },
    {
      projectId: pDevId,
      taskNum: 2,
      title: 'Optimize TanStack Table virtualization for 500+ backup history records',
      desc: 'Improve initial render speed and scroll smoothness on app backup history tab.',
      status: 'in_progress',
      priority: 'medium',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, 6), // Next 7 days
      milestoneId: null,
      labels: ['Performance', 'UI/UX'],
    },
    {
      projectId: pDevId,
      taskNum: 3,
      title: 'Refactor breadcrumbs component to support deep router parameters',
      desc: 'Display human-readable app and project names instead of raw numeric IDs in header navigation.',
      status: 'done',
      priority: 'low',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, -8),
      milestoneId: null,
      labels: ['UI/UX'],
    },
    {
      projectId: pDevId,
      taskNum: 4,
      title: 'Add dark mode contrast adjustments for status badges',
      desc: 'Ensure yellow and orange badge texts pass WCAG AAA contrast ratio on dark surface.',
      status: 'done',
      priority: 'medium',
      type: 'bug',
      dueDate: addDaysUtc(todayCal, -4),
      milestoneId: null,
      labels: ['UI/UX', 'Bug'],
    },
    {
      projectId: pDevId,
      taskNum: 5,
      title: 'Add CSV / JSON export for backup jobs audit table',
      desc: 'Provide one-click filtered export button on jobs table for compliance officers.',
      status: 'todo',
      priority: 'low',
      type: 'feature',
      dueDate: addDaysUtc(todayCal, 15),
      milestoneId: null,
      labels: ['Feature'],
    },
    {
      projectId: pDevId,
      taskNum: 6,
      title: 'Write end-to-end playwright smoke test suite for trigger modal',
      desc: 'Automate manual trigger dialog flow, validation, and real-time polling response.',
      status: 'testing',
      priority: 'medium',
      type: 'chore',
      dueDate: addDaysUtc(todayCal, 1), // Next 7 days
      milestoneId: null,
      labels: ['DevOps'],
    },
    {
      projectId: pDevId,
      taskNum: 7,
      title: 'Standardize Zod validation error messages on form inputs',
      desc: 'Align backend error JSON shape with TanStack Form field-level error renderers.',
      status: 'todo',
      priority: 'none',
      type: 'chore',
      dueDate: null,
      milestoneId: null,
      labels: ['UI/UX'],
    },
    {
      projectId: pDevId,
      taskNum: 8,
      title: 'Benchmark SQLite WAL mode under concurrent scheduler triggers',
      desc: 'Profile busy_timeout under simultaneous backup execution and metric inserts.',
      status: 'backlog',
      priority: 'low',
      type: 'chore',
      dueDate: null,
      milestoneId: null,
      labels: ['Performance', 'Database'],
    },
  ]

  for (let i = 0; i < tasksToSeed.length; i++) {
    const t = tasksToSeed[i]
    const taskId = Number(
      insertTask.run(
        t.projectId,
        t.taskNum,
        t.title,
        t.desc,
        t.status,
        t.priority,
        t.type,
        t.dueDate,
        t.milestoneId,
        '',
        i,
        null,
        subHours(now, 24 * 10).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    for (const labelName of t.labels) {
      if (labelIdMap[labelName]) {
        insertTaskLabelAssign.run(taskId, labelIdMap[labelName])
      }
    }

    if (t.subtasks) {
      for (let sIdx = 0; sIdx < t.subtasks.length; sIdx++) {
        const st = t.subtasks[sIdx]
        insertSubtask.run(
          taskId,
          st.title,
          st.done ? 1 : 0,
          sIdx,
          subHours(now, 24 * 5).toISOString(),
          nowIso,
        )
      }
    }
  }
}

export interface SeedProjectDef {
  name: string
  key: string
  emoji: string
  overviewMarkdown: string
  taskSeq: number
  archivedHoursAgo?: number
  createdHoursAgo: number
}

export interface SeedMilestoneDef {
  projectIndex: number // 0: INFRA, 1: SEC, 2: DEV
  name: string
  targetDaysDelta: number
  state: 'open' | 'closed'
  createdHoursAgo: number
  updatedHoursAgo?: number
}

export const PROJECTS_FIXTURES: SeedProjectDef[] = [
  {
    name: 'Core Infrastructure & Reliability',
    key: 'INFRA',
    emoji: '🏗️',
    overviewMarkdown:
      '# Core Infrastructure & SRE\n\nOrchestration, high-availability storage targets, automated backup testing, and cluster node lifecycle.',
    taskSeq: 12,
    createdHoursAgo: 24 * 45,
  },
  {
    name: 'Security Hardening & Compliance',
    key: 'SEC',
    emoji: '🔐',
    overviewMarkdown:
      '# Security Hardening & Zero-Trust\n\nCredential rotation, TLS cipher suite enforcement, SSRF protections, and encrypted backups audit.',
    taskSeq: 8,
    createdHoursAgo: 24 * 30,
  },
  {
    name: 'Developer Tooling & Platform',
    key: 'DEV',
    emoji: '⚡',
    overviewMarkdown:
      '# Developer Platform & Experience\n\nLocal development seeds, test harnesses, CI pipelines, and developer CLI utilities.',
    taskSeq: 10,
    createdHoursAgo: 24 * 20,
  },
  {
    name: 'Legacy Microservices Migration',
    key: 'LEGACY',
    emoji: '🏛️',
    overviewMarkdown: 'Completed monolith decommission and microservices cutover.',
    taskSeq: 6,
    archivedHoursAgo: 24 * 10,
    createdHoursAgo: 24 * 180,
  },
]

export const MILESTONES_FIXTURES: SeedMilestoneDef[] = [
  {
    projectIndex: 0,
    name: 'Q4 HA Storage Migration',
    targetDaysDelta: 14,
    state: 'open',
    createdHoursAgo: 24 * 20,
  },
  {
    projectIndex: 0,
    name: 'Automated Disaster Recovery Drill',
    targetDaysDelta: 30,
    state: 'open',
    createdHoursAgo: 24 * 10,
  },
  {
    projectIndex: 0,
    name: 'Q3 StorageBox Cutover',
    targetDaysDelta: -45,
    state: 'closed',
    createdHoursAgo: 24 * 90,
    updatedHoursAgo: 24 * 40,
  },
  {
    projectIndex: 1,
    name: 'Annual SOC2 / ISO27001 Backup Audit',
    targetDaysDelta: 21,
    state: 'open',
    createdHoursAgo: 24 * 15,
  },
  {
    projectIndex: 1,
    name: 'Q2 Key Rotation & Secrets Scrub',
    targetDaysDelta: -60,
    state: 'closed',
    createdHoursAgo: 24 * 120,
    updatedHoursAgo: 24 * 55,
  },
]

export const TASK_LABELS_DATA: Array<{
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

export interface SeedMonitorDef {
  projIdIndex: number // 0: Core, 1: Customer, 2: Internal
  svcIdIndex: number // 0: API, 1: DB, 2: Web, 3: Dashboard, 4: CI
  name: string
  type: 'http' | 'tcp' | 'dns' | 'ssl'
  state: 'UP' | 'DEGRADED' | 'DOWN' | 'UNKNOWN' | 'PAUSED'
  critical: number
  targetUrl?: string
  targetHost?: string
  targetPort?: number
  lastRespMs: number
  consecutiveFailures: number
  degradedThresholdMs?: number
  sslDays?: number
  tags: string[]
}

export const UPTIME_PROJECTS_FIXTURES = [
  {
    name: 'Core Infrastructure',
    slug: 'core-infra',
    description: 'Mission critical internal systems, database clusters, and auth gateway',
    hoursAgo: 24 * 40,
  },
  {
    name: 'Customer Facing Systems',
    slug: 'customer-facing',
    description: 'Public marketing website, customer API gateway, and docs portal',
    hoursAgo: 24 * 35,
  },
  {
    name: 'Internal Developer Platforms',
    slug: 'internal-platforms',
    description: 'CI build runners, observability telemetry, and artifact repository',
    hoursAgo: 24 * 25,
  },
]

export const UPTIME_SERVICES_FIXTURES = [
  {
    projIndex: 0,
    name: 'API Gateway & Auth',
    description: 'Better Auth edge proxy and routing gateway',
    hoursAgo: 24 * 40,
  },
  {
    projIndex: 0,
    name: 'PostgreSQL Cluster',
    description: 'Primary database connection pool and replicas',
    hoursAgo: 24 * 40,
  },
  {
    projIndex: 1,
    name: 'Public Website',
    description: 'Marketing landing pages and documentation portal',
    hoursAgo: 24 * 35,
  },
  {
    projIndex: 1,
    name: 'MeeAtWork Web Dashboard',
    description: 'React SPA client web application',
    hoursAgo: 24 * 35,
  },
  {
    projIndex: 2,
    name: 'CI / CD Pipeline Service',
    description: 'Continuous integration test runner queue',
    hoursAgo: 24 * 25,
  },
]

export const UPTIME_MONITORS_FIXTURES: SeedMonitorDef[] = [
  {
    projIdIndex: 0,
    svcIdIndex: 0,
    name: 'API Gateway /health endpoint',
    type: 'http',
    state: 'UP',
    critical: 1,
    targetUrl: 'https://api.meeatwork.com/health',
    lastRespMs: 42.5,
    consecutiveFailures: 0,
    degradedThresholdMs: 300,
    sslDays: 85,
    tags: ['prod', 'critical', 'api', 'eu-west'],
  },
  {
    projIdIndex: 0,
    svcIdIndex: 0,
    name: 'Auth Service Session Endpoint',
    type: 'http',
    state: 'DOWN',
    critical: 1,
    targetUrl: 'https://api.meeatwork.com/api/auth/get-session',
    lastRespMs: 0,
    consecutiveFailures: 4,
    degradedThresholdMs: 400,
    sslDays: 85,
    tags: ['prod', 'critical', 'api'],
  },
  {
    projIdIndex: 0,
    svcIdIndex: 1,
    name: 'PostgreSQL Primary TCP 5432',
    type: 'tcp',
    state: 'UP',
    critical: 1,
    targetHost: 'db.internal.meeatwork.com',
    targetPort: 5432,
    lastRespMs: 8.2,
    consecutiveFailures: 0,
    tags: ['prod', 'critical', 'internal'],
  },
  {
    projIdIndex: 1,
    svcIdIndex: 2,
    name: 'Public Landing Page (HTTPS)',
    type: 'http',
    state: 'DEGRADED',
    critical: 0,
    targetUrl: 'https://meeatwork.com',
    lastRespMs: 780.4,
    consecutiveFailures: 0,
    degradedThresholdMs: 500,
    sslDays: 9,
    tags: ['public', 'prod'],
  },
  {
    projIdIndex: 1,
    svcIdIndex: 3,
    name: 'Web Dashboard Client Bundle',
    type: 'http',
    state: 'UP',
    critical: 1,
    targetUrl: 'https://app.meeatwork.com/version',
    lastRespMs: 65.1,
    consecutiveFailures: 0,
    degradedThresholdMs: 400,
    sslDays: 92,
    tags: ['public', 'prod', 'eu-west'],
  },
  {
    projIdIndex: 2,
    svcIdIndex: 4,
    name: 'CI Runner DNS Resolution',
    type: 'dns',
    state: 'UP',
    critical: 0,
    targetHost: 'git.internal.meeatwork.com',
    lastRespMs: 12.0,
    consecutiveFailures: 0,
    tags: ['internal'],
  },
  {
    projIdIndex: 1,
    svcIdIndex: 2,
    name: 'Wildcard SSL Certificate Renewal',
    type: 'ssl',
    state: 'UP',
    critical: 1,
    targetHost: 'meeatwork.com',
    targetPort: 443,
    lastRespMs: 24.3,
    consecutiveFailures: 0,
    sslDays: 76,
    tags: ['public', 'critical'],
  },
  {
    projIdIndex: 2,
    svcIdIndex: 4,
    name: 'Ephemeral Previews Worker',
    type: 'http',
    state: 'PAUSED',
    critical: 0,
    targetUrl: 'https://preview.internal.meeatwork.com',
    lastRespMs: 0,
    consecutiveFailures: 0,
    tags: ['internal'],
  },
]

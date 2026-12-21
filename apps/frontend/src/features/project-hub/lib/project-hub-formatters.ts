import type { ProjectHubSummaryItem } from '../types/project-hub'

export function formatTasksSummary(tasks: ProjectHubSummaryItem['tasks']): string {
  const parts: string[] = []
  if (tasks.activeCount === 0) {
    parts.push('No active tasks')
  } else {
    parts.push(`${tasks.activeCount} active`)
    if (tasks.inProgressCount > 0) parts.push(`${tasks.inProgressCount} in progress`)
    if (tasks.overdueCount > 0) parts.push(`${tasks.overdueCount} overdue`)
  }
  if (tasks.nextMilestone) {
    parts.push(`Next: ${tasks.nextMilestone.title}`)
  }
  return parts.join(' · ')
}

export function formatBackupSummary(backup: ProjectHubSummaryItem['backup']): string {
  if (!backup.configured) return 'Not configured'
  const lastJob = backup.lastJobAt
    ? `${backup.lastJobStatus ?? 'Configured'} (${new Date(backup.lastJobAt).toLocaleDateString()})`
    : (backup.lastJobStatus ?? 'Configured')
  const parts: string[] = [lastJob]
  if (backup.defaultStorageTargetName) parts.push(backup.defaultStorageTargetName)
  if (backup.nextScheduleRun)
    parts.push(`Next: ${new Date(backup.nextScheduleRun).toLocaleDateString()}`)
  return parts.join(' · ')
}

export function formatUptimeSummary(uptime: ProjectHubSummaryItem['uptime']): string {
  if (!uptime.configured) return 'Not configured'
  const base = `${uptime.health} (${uptime.monitorsUp}/${uptime.monitorsTotal})`
  return uptime.openIncidents > 0 ? `${base} · ${uptime.openIncidents} open` : base
}

export function formatDependenciesSummary(
  dependencies: ProjectHubSummaryItem['dependencies'],
): string {
  if (!dependencies.configured) return 'Not configured'
  const totalVulns =
    dependencies.vulnCritical +
    dependencies.vulnHigh +
    dependencies.vulnMedium +
    dependencies.vulnLow +
    dependencies.vulnUnknown
  const totalOutdated =
    dependencies.outdatedMajor + dependencies.outdatedMinor + dependencies.outdatedPatch
  const vulnPart = `${totalVulns} vuln${totalVulns === 1 ? '' : 's'}`
  const outdatedPart = totalOutdated > 0 ? `${totalOutdated} outdated` : 'up to date'
  return `${vulnPart} · ${outdatedPart}`
}

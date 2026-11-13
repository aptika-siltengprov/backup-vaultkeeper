/**
 * Pure Functional Core for incident transitions and duration calculations.
 */

export function computeIncidentDuration(startedAt: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(startedAt).getTime()) / 1000))
}

export interface IncidentLifecycleDecision {
  action: 'open_down' | 'escalate_down' | 'resolve_down' | 'open_degraded' | 'resolve_auto' | 'noop'
  title?: string
  detectedMessage?: string
  openedMessage?: string
  recoveredMessage?: string
}

export function formatDegradedMessage(
  monitorType: string,
  responseTimeMs: number,
  sslDaysRemaining?: number,
  sslWarnDays?: number | null,
): string {
  const isSslCertWarning =
    monitorType === 'ssl' &&
    sslDaysRemaining !== undefined &&
    sslWarnDays !== null &&
    sslDaysRemaining !== null &&
    sslDaysRemaining <= (sslWarnDays ?? 14)

  if (isSslCertWarning) {
    return `Degraded state detected: SSL certificate expires in ${sslDaysRemaining} day(s)`
  }
  return `Degraded performance detected: response time ${responseTimeMs}ms`
}

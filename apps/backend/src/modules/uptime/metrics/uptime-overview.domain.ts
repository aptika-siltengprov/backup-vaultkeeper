import type { SelfMonitoringComponentStatus } from '../schemas/metrics.schemas.js'

/**
 * Pure Functional Core for evaluating component heartbeat status.
 */
export function evaluateHeartbeat(
  lastHeartbeatAt: string | null | undefined,
  lastExecutionAt: string | null | undefined,
  maxThresholdSeconds: number,
  nowMs: number,
): SelfMonitoringComponentStatus {
  if (!lastHeartbeatAt) {
    return {
      healthy: false,
      heartbeat_age_seconds: null,
      last_heartbeat_at: null,
      last_execution_at: null,
    }
  }

  const ageSeconds = Math.max(0, Math.floor((nowMs - new Date(lastHeartbeatAt).getTime()) / 1000))
  return {
    healthy: ageSeconds <= maxThresholdSeconds,
    heartbeat_age_seconds: ageSeconds,
    last_heartbeat_at: lastHeartbeatAt,
    last_execution_at: lastExecutionAt ?? null,
  }
}

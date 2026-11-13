import type { MonitorState } from '../schemas/monitors.schemas.js'

// Precedence order: DOWN > UNKNOWN > DEGRADED > UP
const PRECEDENCE_RANK: Record<MonitorState, number> = {
  DOWN: 4,
  UNKNOWN: 3,
  DEGRADED: 2,
  UP: 1,
  PAUSED: 0,
}

/**
 * Pure Functional Core: computes aggregate health state from a list of monitor states.
 * Precedence: DOWN > UNKNOWN > DEGRADED > UP. PAUSED monitors are ignored.
 */
export function computeAggregateHealth(states: MonitorState[]): MonitorState {
  if (states.length === 0) return 'UNKNOWN'

  let worst: MonitorState = 'UP'
  let highestRank = 0

  for (const s of states) {
    if (s === 'PAUSED') continue
    const rank = PRECEDENCE_RANK[s] ?? 0
    if (rank > highestRank) {
      highestRank = rank
      worst = s
    }
  }

  if (highestRank === 0) return 'UNKNOWN'
  return worst
}

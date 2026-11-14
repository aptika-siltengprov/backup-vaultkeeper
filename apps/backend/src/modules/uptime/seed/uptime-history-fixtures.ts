import { subHours, subMinutes, floorToHourIso } from '../../../seed/types.js'
import type { SeedMonitorDef } from './uptime-fixtures.js'

export interface InsertStmt {
  run: (...args: unknown[]) => { lastInsertRowid: number | bigint }
}

export function seedUptimeChecksAndMetrics(
  insertResult: InsertStmt,
  insertHourly: InsertStmt,
  monitorIds: number[],
  monitorsToSeed: SeedMonitorDef[],
  now: Date,
): void {
  for (let mIdx = 0; mIdx < monitorIds.length; mIdx++) {
    const monId = monitorIds[mIdx]
    const mDef = monitorsToSeed[mIdx]
    if (mDef.state === 'PAUSED') continue

    for (let c = 15; c >= 1; c--) {
      const checkTime = subMinutes(now, c * 2)
      const isDown = mDef.state === 'DOWN' && c <= 8
      const isDegraded = mDef.state === 'DEGRADED'

      const baseResp = isDown ? 0 : isDegraded ? 750 + Math.random() * 80 : 35 + Math.random() * 20
      const state = isDown ? 'DOWN' : isDegraded ? 'DEGRADED' : 'UP'
      const code = isDown ? 503 : 200
      const errMsg = isDown
        ? 'HTTP 503 Service Unavailable: upstream database connection pool exhausted'
        : null

      insertResult.run(
        monId,
        state,
        code,
        baseResp,
        isDown ? null : 4.5,
        isDown ? null : 8.2,
        isDown ? null : 12.1,
        isDown ? null : baseResp * 0.7,
        isDown ? 0 : 4096,
        errMsg,
        checkTime.toISOString(),
      )
    }

    for (let h = 23; h >= 0; h--) {
      const bucketIso = floorToHourIso(subHours(now, h).toISOString())
      const total = 60
      let down = 0
      let degraded = 0
      let up = total

      if (mDef.state === 'DOWN' && h <= 1) {
        down = h === 0 ? 55 : 30
        up = total - down
      } else if (mDef.state === 'DEGRADED' && h <= 6) {
        degraded = 40
        up = total - degraded
      }

      const uptimePct = Number((((up + degraded) / total) * 100).toFixed(2))
      const baseAvg = mDef.state === 'DEGRADED' ? 680.0 : 45.0 + (h % 5) * 4
      const minResp = baseAvg * 0.8
      const maxResp = baseAvg * 1.6
      const p95Resp = baseAvg * 1.3

      insertHourly.run(
        monId,
        bucketIso,
        total,
        up,
        degraded,
        down,
        uptimePct,
        minResp,
        maxResp,
        baseAvg,
        p95Resp,
      )
    }
  }
}

export function seedUptimeIncidentsAndEvents(
  insertIncident: InsertStmt,
  insertEvent: InsertStmt,
  monitorIds: number[],
  now: Date,
  nowIso: string,
): void {
  // Open Incident on Auth Monitor
  const authMonId = monitorIds[1]
  const openIncStarted = subMinutes(now, 45)
  const openIncId = Number(
    insertIncident.run(
      authMonId,
      'Auth Service Session Endpoint Failing (HTTP 503)',
      'down',
      'open',
      'auto',
      openIncStarted.toISOString(),
      null,
      null,
      openIncStarted.toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  insertEvent.run(
    openIncId,
    'detected',
    'Monitor detected consecutive HTTP 503 responses across 3 retry probes.',
    openIncStarted.toISOString(),
  )
  insertEvent.run(
    openIncId,
    'opened',
    'Incident automatically escalated to severity DOWN.',
    openIncStarted.toISOString(),
  )
  insertEvent.run(
    openIncId,
    'note',
    'Engineering investigating database connection pool exhaustion on replica cluster.',
    subMinutes(now, 20).toISOString(),
  )

  // Resolved Incident 1
  const apiMonId = monitorIds[0]
  const res1Started = subHours(now, 48)
  const res1Ended = subHours(now, 47.3)
  const res1Duration = Math.floor((res1Ended.getTime() - res1Started.getTime()) / 1000)

  const res1Id = Number(
    insertIncident.run(
      apiMonId,
      'High latency degradation on API Gateway /health',
      'degraded',
      'resolved',
      'auto',
      res1Started.toISOString(),
      res1Ended.toISOString(),
      res1Duration,
      res1Started.toISOString(),
      res1Ended.toISOString(),
    ).lastInsertRowid,
  )

  insertEvent.run(
    res1Id,
    'detected',
    'Response time exceeded degraded threshold (300ms) with p95 at 820ms.',
    res1Started.toISOString(),
  )
  insertEvent.run(
    res1Id,
    'opened',
    'Incident registered with severity DEGRADED.',
    res1Started.toISOString(),
  )
  insertEvent.run(
    res1Id,
    'recovered',
    'Traffic re-routed away from congested upstream edge node. Response time back under 40ms.',
    res1Ended.toISOString(),
  )
  insertEvent.run(
    res1Id,
    'resolved',
    'Incident resolved automatically after 10 consecutive healthy checks.',
    res1Ended.toISOString(),
  )

  // Resolved Incident 2
  const sslMonId = monitorIds[6]
  const res2Started = subHours(now, 120)
  const res2Ended = subHours(now, 119)
  const res2Duration = 3600

  const res2Id = Number(
    insertIncident.run(
      sslMonId,
      'Cert-Manager ACME challenge renew warning',
      'degraded',
      'resolved',
      'manual',
      res2Started.toISOString(),
      res2Ended.toISOString(),
      res2Duration,
      res2Started.toISOString(),
      res2Ended.toISOString(),
    ).lastInsertRowid,
  )

  insertEvent.run(
    res2Id,
    'opened',
    'Manual incident opened during DNS ACME renewal propagation delay.',
    res2Started.toISOString(),
  )
  insertEvent.run(
    res2Id,
    'resolved',
    'Cert-manager renewed Let’s Encrypt certificate successfully.',
    res2Ended.toISOString(),
  )
}

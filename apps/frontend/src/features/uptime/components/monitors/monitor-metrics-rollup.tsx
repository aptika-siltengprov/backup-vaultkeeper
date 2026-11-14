import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatLatency, formatPercentage } from '@/lib/formatters'
import { formatRelativeTime } from '@/lib/date'
import type { MonitorMetrics } from '../../types/index.js'

export interface MonitorMetricsRollupProps {
  metrics: MonitorMetrics
}

export function MonitorMetricsRollup({ metrics }: MonitorMetricsRollupProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Availability 24h</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatPercentage(metrics.availability.uptime24h)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Availability 7d</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatPercentage(metrics.availability.uptime7d)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Availability 30d</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatPercentage(metrics.availability.uptime30d)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Availability 1y</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatPercentage(metrics.availability.uptime1y)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Current Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.current)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Average Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.avg)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Min Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.min)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Max Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.max)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">P95 Latency</CardDescription>
            <CardTitle className="text-lg font-bold">
              {formatLatency(metrics.latency.p95)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">
            Response Time Trend & Phase Breakdown
          </CardTitle>
          <CardDescription className="text-xs">
            Latency breakdown (DNS, TCP, TLS, TTFB) across recent check executions
          </CardDescription>
        </CardHeader>
        <CardContent>
          {metrics.rawChecks.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No recent check telemetry recorded yet.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-blue-500" /> DNS
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-amber-500" /> TCP
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-purple-500" /> TLS
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-emerald-500" /> Server (TTFB)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-slate-400" /> Transfer
                </span>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {metrics.rawChecks.slice(0, 10).map((check) => {
                  const total = Math.max(check.responseTimeMs, 1)
                  const dnsMs = check.dnsTimeMs ?? 0
                  const tcpMs = check.tcpTimeMs ?? 0
                  const tlsMs = check.tlsTimeMs ?? 0
                  const serverWaitMs = Math.max(0, (check.ttfbMs ?? 0) - (dnsMs + tcpMs + tlsMs))
                  const transferMs = Math.max(
                    0,
                    check.responseTimeMs - Math.max(check.ttfbMs ?? 0, dnsMs + tcpMs + tlsMs),
                  )

                  const dnsPct = (dnsMs / total) * 100
                  const tcpPct = (tcpMs / total) * 100
                  const tlsPct = (tlsMs / total) * 100
                  const serverWaitPct = (serverWaitMs / total) * 100
                  const transferPct = (transferMs / total) * 100

                  return (
                    <div key={check.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-muted-foreground">
                          {formatRelativeTime(check.checkedAt)}
                        </span>
                        <span className="font-semibold">{formatLatency(check.responseTimeMs)}</span>
                      </div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary/50">
                        {dnsPct > 0 && (
                          <div
                            style={{ width: `${dnsPct}%` }}
                            className="bg-blue-500"
                            title={`DNS: ${formatLatency(check.dnsTimeMs)}`}
                          />
                        )}
                        {tcpPct > 0 && (
                          <div
                            style={{ width: `${tcpPct}%` }}
                            className="bg-amber-500"
                            title={`TCP: ${formatLatency(check.tcpTimeMs)}`}
                          />
                        )}
                        {tlsPct > 0 && (
                          <div
                            style={{ width: `${tlsPct}%` }}
                            className="bg-purple-500"
                            title={`TLS: ${formatLatency(check.tlsTimeMs)}`}
                          />
                        )}
                        {serverWaitPct > 0 && (
                          <div
                            style={{ width: `${serverWaitPct}%` }}
                            className="bg-emerald-500"
                            title={`Server wait: ${formatLatency(serverWaitMs)} (TTFB: ${formatLatency(check.ttfbMs)})`}
                          />
                        )}
                        {transferPct > 0 && (
                          <div
                            style={{ width: `${transferPct}%` }}
                            className="bg-slate-400"
                            title={`Transfer: ${formatLatency(transferMs)}`}
                          />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

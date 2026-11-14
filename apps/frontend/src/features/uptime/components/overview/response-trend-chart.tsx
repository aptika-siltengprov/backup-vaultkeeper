import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { StatusBadge } from '@/components/shared/status-badge'
import type { SslExpiryWarning, ResponseTimeTrendPoint } from '../../types/index.js'
import { RiShieldCheckLine, RiTimeLine } from '@remixicon/react'

interface ResponseTrendChartProps {
  sslWarnings: SslExpiryWarning[]
  responseTimeTrends: ResponseTimeTrendPoint[]
}

export function ResponseTrendChart({ sslWarnings, responseTimeTrends }: ResponseTrendChartProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">SSL Certificate Expiration</CardTitle>
          <CardDescription>Certificates expiring within 30 days</CardDescription>
        </CardHeader>
        <CardContent>
          {sslWarnings.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground">
              <RiShieldCheckLine className="size-8 text-emerald-500 mb-1" />
              <p className="text-xs">No SSL certificates expiring soon</p>
            </div>
          ) : (
            <div className="divide-y text-xs">
              {sslWarnings.map((warning) => (
                <div
                  key={warning.monitorId}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-semibold">{warning.monitorName}</span>
                    <p className="text-muted-foreground">
                      {warning.targetHost}
                      {warning.targetPort ? `:${warning.targetPort}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={warning.sslDaysRemaining <= 7 ? 'destructive' : 'warning'}>
                    {warning.sslDaysRemaining}d remaining
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card data-testid="response-time-trends">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Response Time Trends</CardTitle>
          <CardDescription>Fleet hourly average response time (ms)</CardDescription>
        </CardHeader>
        <CardContent>
          {responseTimeTrends.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground">
              <RiTimeLine className="size-8 mb-1" />
              <p className="text-xs">No trend data available yet</p>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {responseTimeTrends.slice(-8).map((point, idx) => (
                  <div key={idx} className="border p-2 text-center rounded-none bg-muted/20">
                    <div className="text-[10px] text-muted-foreground truncate">
                      {new Date(point.hourBucket).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                    <div className="text-sm font-semibold mt-0.5">
                      {Math.round(point.avgResponseMs)}ms
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

import { Link } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { StatusBadge } from '@/components/shared/status-badge'
import type { Incident, IncidentStatus } from '../../types/index.js'
import { RiCheckLine } from '@remixicon/react'

function getIncidentStatus(status: IncidentStatus) {
  switch (status) {
    case 'resolved':
      return 'success' as const
    case 'open':
    case 'investigating':
      return 'destructive' as const
    case 'identified':
    case 'monitoring':
      return 'warning' as const
    default:
      return 'muted' as const
  }
}

interface ActiveIncidentsCardProps {
  activeIncidents: Incident[]
  recentRecoveries: Incident[]
}

export function ActiveIncidentsCard({
  activeIncidents,
  recentRecoveries,
}: ActiveIncidentsCardProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-sm font-semibold">Active Incidents</CardTitle>
            <CardDescription>Ongoing outages and disruptions</CardDescription>
          </div>
          <Link to={'/uptime/incidents' as never} className="text-xs text-primary hover:underline">
            Incidents &rarr;
          </Link>
        </CardHeader>
        <CardContent>
          {activeIncidents.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center">
              <RiCheckLine className="size-8 text-emerald-500 mb-1" />
              <p className="text-xs font-medium">No active incidents</p>
              <p className="text-[11px] text-muted-foreground">All monitored services healthy</p>
            </div>
          ) : (
            <div className="divide-y text-xs">
              {activeIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        {inc.monitorName || `Monitor #${inc.monitorId}`}
                      </span>
                      <StatusBadge status={getIncidentStatus(inc.status)} size="sm">
                        {inc.status}
                      </StatusBadge>
                    </div>
                    <p className="text-muted-foreground mt-0.5">{inc.cause}</p>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {new Date(inc.startedAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-sm font-semibold">Recent Recoveries</CardTitle>
            <CardDescription>Resolved incidents in the last 24h</CardDescription>
          </div>
          <Link to={'/uptime/incidents' as never} className="text-xs text-primary hover:underline">
            History &rarr;
          </Link>
        </CardHeader>
        <CardContent>
          {recentRecoveries.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground">
              <p className="text-xs">No recent recoveries</p>
            </div>
          ) : (
            <div className="divide-y text-xs">
              {recentRecoveries.map((inc) => (
                <div
                  key={inc.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        {inc.monitorName || `Monitor #${inc.monitorId}`}
                      </span>
                      <StatusBadge status="success" size="sm">
                        {inc.status}
                      </StatusBadge>
                    </div>
                    <p className="text-muted-foreground mt-0.5">{inc.cause}</p>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {inc.durationSeconds
                      ? `${Math.round(inc.durationSeconds / 60)}m duration`
                      : 'resolved'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

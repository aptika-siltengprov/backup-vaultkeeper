import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate, formatRelativeTime } from '@/lib/date'
import { formatIncidentDuration } from '@/lib/formatters'
import { addUptimeIncidentNote, resolveUptimeIncident } from '../../api/uptime-incidents-api.js'
import type { Incident } from '../../types/index.js'
import { RiCheckLine } from '@remixicon/react'
import { Await, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { IncidentTimeline } from './incident-timeline.js'

export interface UptimeIncidentDetailPageProps {
  incidentPromise: Promise<Incident>
}

export function UptimeIncidentDetailPage({ incidentPromise }: UptimeIncidentDetailPageProps) {
  return (
    <PageWrapper>
      <Await
        promise={incidentPromise}
        fallback={<TableSkeleton rowCount={5} columnWidths={['w-48', 'w-32', 'w-24', 'w-24']} />}
      >
        {(incident) => <IncidentDetailContent incident={incident} />}
      </Await>
    </PageWrapper>
  )
}

function IncidentDetailContent({ incident }: { incident: Incident }) {
  const router = useRouter()
  const [newNote, setNewNote] = React.useState('')
  const [isPostingNote, setIsPostingNote] = React.useState(false)
  const [isResolveDialogOpen, setIsResolveDialogOpen] = React.useState(false)
  const [isResolving, setIsResolving] = React.useState(false)

  const isOpen = incident.status === 'open'

  const handlePostNote = async () => {
    const trimmed = newNote.trim()
    if (!trimmed) return

    setIsPostingNote(true)
    try {
      const res = await addUptimeIncidentNote(incident.id, trimmed)
      if (!res.success) {
        toast.error(res.error || 'Failed to post note')
        return
      }

      toast.success('Note added to timeline')
      setNewNote('')
      await router.invalidate()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setIsPostingNote(false)
    }
  }

  const handleResolve = async () => {
    setIsResolving(true)
    try {
      const res = await resolveUptimeIncident(incident.id)

      if (!res.success) {
        toast.error(res.error || 'Failed to resolve incident')
        return
      }

      toast.success('Incident resolved successfully')
      setIsResolveDialogOpen(false)
      await router.invalidate()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setIsResolving(false)
    }
  }

  const events = incident.events ?? []
  usePageHeader({
    title: incident.title || incident.cause,
    description: incident.monitorName
      ? `${incident.monitorName}${incident.projectName ? ` • ${incident.projectName}` : ''}`
      : 'Incident Details',
    action: isOpen
      ? {
          label: 'Resolve Incident',
          ariaLabel: 'Resolve incident',
          icon: <RiCheckLine />,
          onClick: () => setIsResolveDialogOpen(true),
        }
      : undefined,
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge
          status={isOpen ? 'destructive' : 'success'}
          className="text-xs uppercase font-mono"
        >
          {incident.status}
        </StatusBadge>
        <StatusBadge
          status={incident.severity === 'degraded' ? 'warning' : 'destructive'}
          className="text-xs uppercase font-mono"
        >
          {incident.severity || 'down'}
        </StatusBadge>
        <Badge variant="outline" className="text-xs">
          Source: {incident.source || 'auto'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Affected Monitor</CardDescription>
            <CardTitle className="text-sm font-semibold truncate">
              <Link
                to="/uptime/monitors/$monitorId"
                params={{ monitorId: String(incident.monitorId) }}
                className="hover:underline text-primary"
              >
                {incident.monitorName || `Monitor #${incident.monitorId}`}
              </Link>
            </CardTitle>
            {(incident.projectName || incident.serviceName) && (
              <p className="text-xs text-muted-foreground truncate pt-0.5">
                {[incident.projectName, incident.serviceName].filter(Boolean).join(' • ')}
              </p>
            )}
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Started</CardDescription>
            <CardTitle className="text-sm font-semibold">
              {formatDate(incident.startedAt)}
            </CardTitle>
            <p className="text-xs text-muted-foreground pt-0.5">
              {formatRelativeTime(incident.startedAt)}
            </p>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Resolved</CardDescription>
            <CardTitle className="text-sm font-semibold">
              {incident.resolvedAt ? formatDate(incident.resolvedAt) : 'Ongoing'}
            </CardTitle>
            <p className="text-xs text-muted-foreground pt-0.5">
              {incident.resolvedAt ? formatRelativeTime(incident.resolvedAt) : 'Active incident'}
            </p>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-xs">Total Duration</CardDescription>
            <CardTitle className="text-sm font-semibold font-mono">
              {formatIncidentDuration(incident.durationSeconds)}
            </CardTitle>
            <p className="text-xs text-muted-foreground pt-0.5">
              {isOpen ? 'Accumulating' : 'Final duration'}
            </p>
          </CardHeader>
        </Card>
      </div>

      <IncidentTimeline
        events={events}
        isOpen={isOpen}
        newNote={newNote}
        onNewNoteChange={setNewNote}
        onPostNote={handlePostNote}
        isPostingNote={isPostingNote}
      />

      <ConfirmDialog
        open={isResolveDialogOpen}
        onOpenChange={setIsResolveDialogOpen}
        title="Confirm Resolution"
        description="Are you sure you want to resolve this incident? This will mark the incident as resolved and record the total duration."
        confirmText={isResolving ? 'Resolving...' : 'Confirm Resolve'}
        onConfirm={handleResolve}
        loading={isResolving}
      />
    </div>
  )
}

import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { formatDate, formatRelativeTime } from '@/lib/date'
import { addUptimeIncidentNote } from '@/services/add-uptime-incident-note'
import { fetchUptimeIncident } from '@/services/fetch-uptime-incident'
import { resolveUptimeIncident } from '@/services/resolve-uptime-incident'
import type { Incident, IncidentEventType } from '@/types/uptime'
import {
  RiAlarmWarningLine,
  RiArrowLeftLine,
  RiChat3Line,
  RiCheckLine,
  RiCheckboxCircleLine,
  RiErrorWarningLine,
  RiLoader2Line,
  RiSendPlaneLine,
} from '@remixicon/react'
import { Await, createFileRoute, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'

export const Route = createFileRoute('/_auth/uptime/incidents/$incidentId')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as
        { incidentPromise?: Promise<{ title?: string; cause?: string }> } | undefined
      if (loaderData?.incidentPromise) {
        return loaderData.incidentPromise.then((i) => i.title || i.cause || 'Incident Detail')
      }
      return 'Incident Detail'
    },
  },
  loader: ({ params: { incidentId } }) => {
    const id = Number(incidentId)
    const incidentPromise = fetchUptimeIncident(id)
    return { incidentPromise }
  },
  component: IncidentDetailPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load incident details. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function IncidentDetailPage() {
  const { incidentPromise } = Route.useLoaderData() as {
    incidentPromise: Promise<Incident>
  }

  return (
    <div className="space-y-6 pt-4">
      <Await
        promise={incidentPromise}
        fallback={<TableSkeleton rowCount={5} columnWidths={['w-48', 'w-32', 'w-24', 'w-24']} />}
      >
        {(incident) => <IncidentDetailContent incident={incident} />}
      </Await>
    </div>
  )
}

function formatDurationSeconds(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return 'Ongoing'
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`
}

function getTimelineIcon(type: IncidentEventType) {
  switch (type) {
    case 'detected':
      return <RiAlarmWarningLine className="size-4 text-amber-500" />
    case 'opened':
      return <RiErrorWarningLine className="size-4 text-red-500" />
    case 'note':
      return <RiChat3Line className="size-4 text-blue-500" />
    case 'recovered':
      return <RiCheckboxCircleLine className="size-4 text-emerald-500" />
    case 'resolved':
      return <RiCheckLine className="size-4 text-emerald-500" />
    default:
      return <RiChat3Line className="size-4 text-muted-foreground" />
  }
}

function IncidentDetailContent({ incident }: { incident: Incident }) {
  const router = useRouter()
  const [newNote, setNewNote] = React.useState('')
  const [isPostingNote, setIsPostingNote] = React.useState(false)
  const [isResolveDialogOpen, setIsResolveDialogOpen] = React.useState(false)
  const [resolveMessage, setResolveMessage] = React.useState('')
  const [isResolving, setIsResolving] = React.useState(false)

  const isOpen = incident.status === 'open' || incident.status !== 'resolved'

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
      const res = await resolveUptimeIncident(incident.id, {
        message: resolveMessage.trim() || undefined,
      })

      if (!res.success) {
        toast.error(res.error || 'Failed to resolve incident')
        return
      }

      toast.success('Incident resolved successfully')
      setIsResolveDialogOpen(false)
      setResolveMessage('')
      await router.invalidate()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setIsResolving(false)
    }
  }

  const events = incident.events ?? []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            to="/uptime/incidents"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <RiArrowLeftLine className="size-3.5" />
            Back to Incidents
          </Link>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <h1 className="text-xl font-bold tracking-tight">{incident.title || incident.cause}</h1>
            <Badge
              variant={isOpen ? 'destructive' : 'success'}
              className="text-xs uppercase font-mono"
            >
              {incident.status}
            </Badge>
            <Badge
              variant={incident.severity === 'degraded' ? 'warning' : 'destructive'}
              className="text-xs uppercase font-mono"
            >
              {incident.severity || 'down'}
            </Badge>
            <Badge variant="outline" className="text-xs">
              Source: {incident.source || 'auto'}
            </Badge>
          </div>
        </div>

        {isOpen && (
          <Button
            onClick={() => setIsResolveDialogOpen(true)}
            className="gap-1.5 self-start sm:self-auto bg-emerald-600 hover:bg-emerald-700 text-white"
            aria-label="Resolve incident"
          >
            <RiCheckLine className="size-4" />
            Resolve Incident
          </Button>
        )}
      </div>

      {/* Incident Summary Info Cards */}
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
              {formatDurationSeconds(incident.durationSeconds)}
            </CardTitle>
            <p className="text-xs text-muted-foreground pt-0.5">
              {isOpen ? 'Accumulating' : 'Final duration'}
            </p>
          </CardHeader>
        </Card>
      </div>

      {/* Chronological Event Timeline */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Event Timeline</CardTitle>
          <CardDescription className="text-xs">
            Chronological audit trail of automated probe triggers, status shifts, and operator
            notes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {events.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No timeline events recorded yet.
            </div>
          ) : (
            <div className="relative pl-6 space-y-6 before:absolute before:bottom-0 before:top-2 before:left-[11px] before:w-[2px] before:bg-border/60">
              {events.map((event) => (
                <div key={event.id} className="relative flex items-start gap-3">
                  <div className="absolute -left-6 mt-0.5 flex size-5 items-center justify-center rounded-full bg-background border border-border shadow-xs">
                    {getTimelineIcon(event.eventType)}
                  </div>
                  <div className="flex-1 space-y-1 pt-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold capitalize">{event.eventType}</span>
                      <span className="text-xs text-muted-foreground font-mono">
                        {formatDate(event.createdAt)} ({formatRelativeTime(event.createdAt)})
                      </span>
                    </div>
                    <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">
                      {event.message}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add Timeline Note Box (always available for operators) */}
          <div className="pt-4 border-t space-y-3">
            <div className="text-xs font-semibold text-foreground">Post Operator Note</div>
            <Textarea
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Post an operational update or note regarding diagnosis, mitigation, or follow-up..."
              rows={3}
              className="text-xs"
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={handlePostNote}
                disabled={isPostingNote || !newNote.trim()}
                className="gap-1.5"
                aria-label="Post note"
              >
                {isPostingNote ? (
                  <>
                    <RiLoader2Line className="size-3.5 animate-spin" />
                    Posting...
                  </>
                ) : (
                  <>
                    <RiSendPlaneLine className="size-3.5" />
                    Post Note
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Resolve Incident Dialog */}
      <ConfirmDialog
        open={isResolveDialogOpen}
        onOpenChange={setIsResolveDialogOpen}
        title="Confirm Resolution"
        description="Are you sure you want to resolve this incident? This will mark the incident as resolved and record the total duration."
        confirmText={isResolving ? 'Resolving...' : 'Confirm Resolve'}
        onConfirm={handleResolve}
      />
    </div>
  )
}

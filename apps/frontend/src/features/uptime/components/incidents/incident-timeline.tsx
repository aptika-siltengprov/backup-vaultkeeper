import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/shared/placeholder-states'
import { formatDate, formatRelativeTime } from '@/lib/date'
import {
  RiAlarmWarningLine,
  RiChat3Line,
  RiCheckLine,
  RiCheckboxCircleLine,
  RiErrorWarningLine,
  RiLoader2Line,
  RiSendPlaneLine,
} from '@remixicon/react'
import type { IncidentEvent, IncidentEventType } from '../../types/index.js'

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

export interface IncidentTimelineProps {
  events: IncidentEvent[]
  isOpen: boolean
  newNote: string
  onNewNoteChange: (val: string) => void
  onPostNote: () => Promise<void>
  isPostingNote: boolean
}

export function IncidentTimeline({
  events,
  isOpen,
  newNote,
  onNewNoteChange,
  onPostNote,
  isPostingNote,
}: IncidentTimelineProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold">Event Timeline</CardTitle>
        <CardDescription className="text-xs">
          Chronological audit trail of automated check cycle triggers, status shifts, and operator
          notes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {events.length === 0 ? (
          <EmptyState message="No timeline events recorded yet." className="py-6" />
        ) : (
          <div className="relative pl-6 space-y-6 before:absolute before:bottom-0 before:top-2 before:left-[11px] before:w-[2px] before:bg-border/60">
            {events.map((event) => (
              <div key={event.id} className="relative flex items-start gap-3">
                <div className="absolute -left-6 mt-0.5 flex size-5 items-center justify-center rounded-full bg-background border border-border shadow-xs">
                  {getTimelineIcon(event.eventType)}
                </div>
                <div className="flex-1 space-y-1 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-xs uppercase font-mono">
                      {event.eventType}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(event.createdAt)} ({formatRelativeTime(event.createdAt)})
                    </span>
                  </div>
                  {event.message && (
                    <p className="text-xs whitespace-pre-wrap rounded-md bg-muted/40 p-2 text-foreground">
                      {event.message}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {isOpen && (
          <div className="border-t pt-4 space-y-3">
            <h4 className="text-xs font-semibold text-foreground">Add Timeline Note</h4>
            <div className="space-y-2">
              <Textarea
                placeholder="Post an operational update or note regarding diagnosis, mitigation, or follow-up..."
                value={newNote}
                onChange={(e) => onNewNoteChange(e.target.value)}
                className="text-xs h-20"
                disabled={isPostingNote}
              />
              <div className="flex justify-end">
                <Button
                  size="sm"
                  onClick={onPostNote}
                  disabled={isPostingNote || !newNote.trim()}
                  className="gap-1.5"
                >
                  {isPostingNote ? (
                    <RiLoader2Line className="size-3.5 animate-spin" />
                  ) : (
                    <RiSendPlaneLine className="size-3.5" />
                  )}
                  Post Note
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

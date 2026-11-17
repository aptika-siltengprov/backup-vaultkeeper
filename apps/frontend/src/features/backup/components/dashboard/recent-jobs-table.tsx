import { StatusBadge } from '@/components/shared/status-badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TriggerBadge } from '@/components/shared/trigger-badge'
import { formatDuration } from '@/lib/formatters'
import { formatRelativeTime } from '@/lib/date'
import { RiLoaderLine } from '@remixicon/react'
import { useNavigate } from '@tanstack/react-router'
import type { BackupJob } from '../../types'

function renderStatusBadge(status: string) {
  switch (status) {
    case 'triggered':
      return <StatusBadge status="info">Triggered</StatusBadge>
    case 'in_progress':
      return (
        <StatusBadge status="info">
          <RiLoaderLine className="h-3 w-3 animate-spin mr-1 inline" />
          In Progress
        </StatusBadge>
      )
    case 'success':
      return <StatusBadge status="success">Success</StatusBadge>
    case 'failed':
      return <StatusBadge status="destructive">Failed</StatusBadge>
    case 'rejected':
      return <StatusBadge status="warning">Rejected</StatusBadge>
    default:
      return <StatusBadge status="muted">{status}</StatusBadge>
  }
}

export interface RecentJobsTableProps {
  jobs: BackupJob[]
}

export function RecentJobsTable({ jobs }: RecentJobsTableProps) {
  const navigate = useNavigate()

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold tracking-tight">Recent Backup Jobs</h2>
      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Job ID</TableHead>
              <TableHead>App</TableHead>
              <TableHead>Storage Target</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Trigger</TableHead>
              <TableHead>Triggered At</TableHead>
              <TableHead>Duration</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center">
                  <span className="text-muted-foreground text-sm">No backup jobs found.</span>
                </TableCell>
              </TableRow>
            ) : (
              jobs.map((job) => (
                <TableRow
                  key={job.id}
                  className="cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() =>
                    navigate({
                      to: '/projects/$projectId',
                      params: { projectId: String(job.appId) },
                      search: { tab: 'backups' },
                    })
                  }
                >
                  <TableCell className="font-mono text-xs font-semibold">
                    {job.id.substring(0, 10)}...
                  </TableCell>
                  <TableCell className="font-medium">
                    {job.appName || `App #${job.appId}`}
                  </TableCell>
                  <TableCell>{job.storageTargetName}</TableCell>
                  <TableCell>{renderStatusBadge(job.status)}</TableCell>
                  <TableCell>
                    <TriggerBadge triggeredBy={job.triggeredBy} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatRelativeTime(job.triggeredAt)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDuration(job.durationSeconds)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

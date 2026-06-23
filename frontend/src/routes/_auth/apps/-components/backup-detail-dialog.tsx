import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatBytes, formatDuration } from '@/lib/formatters'
import { formatRelativeTime } from '@/lib/date'
import { RiDownload2Line, RiLoaderLine } from '@remixicon/react'
import type { BackupJob } from '@/types'
import { toast } from 'sonner'
import * as React from 'react'

interface BackupDetailDialogProps {
  job: BackupJob
  open: boolean
  onOpenChange: (open: boolean) => void
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-4 py-2">
      <span className="text-xs font-medium text-muted-foreground w-32 shrink-0 uppercase tracking-wider">
        {label}
      </span>
      <div className="text-sm">{children}</div>
    </div>
  )
}

export function BackupDetailDialog({ job, open, onOpenChange }: BackupDetailDialogProps) {
  const [downloading, setDownloading] = React.useState(false)

  const handleDownload = async () => {
    setDownloading(true)
    try {
      const res = await fetch(`/api/backup-jobs/${job.id}/download`)
      if (!res.ok) throw new Error('Download failed')

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = job.fileName || `backup-${job.id}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download backup file')
    } finally {
      setDownloading(false)
    }
  }

  const statusBadge = () => {
    switch (job.status) {
      case 'triggered':
        return <Badge variant="info">Triggered</Badge>
      case 'in_progress':
        return <Badge variant="info">In Progress</Badge>
      case 'success':
        return <Badge variant="success">Success</Badge>
      case 'failed':
        return <Badge variant="destructive">Failed</Badge>
      case 'rejected':
        return <Badge variant="warning">Rejected</Badge>
      default:
        return <Badge variant="muted">{job.status}</Badge>
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Backup Detail</DialogTitle>
        </DialogHeader>

        <div className="space-y-1 border p-4 bg-muted/30">
          <DetailRow label="Job ID">
            <code className="text-xs font-mono">{job.id}</code>
          </DetailRow>
          <DetailRow label="Status">{statusBadge()}</DetailRow>
          <DetailRow label="Trigger">
            {job.triggeredBy === 'manual' ? (
              <Badge variant="secondary">Manual</Badge>
            ) : (
              <Badge variant="outline">Self</Badge>
            )}
          </DetailRow>
          <DetailRow label="Storage Target">{job.storageTargetName}</DetailRow>
          <DetailRow label="Triggered At">
            <span title={job.triggeredAt}>{formatRelativeTime(job.triggeredAt)}</span>
          </DetailRow>
          {job.startedAt && (
            <DetailRow label="Started At">
              <span title={job.startedAt}>{formatRelativeTime(job.startedAt)}</span>
            </DetailRow>
          )}
          {job.completedAt && (
            <DetailRow label="Completed At">
              <span title={job.completedAt}>{formatRelativeTime(job.completedAt)}</span>
            </DetailRow>
          )}
          <DetailRow label="Duration">{formatDuration(job.durationSeconds)}</DetailRow>
          <DetailRow label="Size">{formatBytes(job.bytesUploaded)}</DetailRow>
          {job.errorMessage && (
            <DetailRow label="Error">
              <span className="text-destructive">{job.errorMessage}</span>
            </DetailRow>
          )}
          {job.fileName && <DetailRow label="File Name">{job.fileName}</DetailRow>}
          {job.filePath && (
            <DetailRow label="File Path">
              <code className="text-xs font-mono">{job.filePath}</code>
            </DetailRow>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          {job.filePath && (
            <Button onClick={handleDownload} disabled={downloading}>
              {downloading ? (
                <RiLoaderLine className="h-4 w-4 animate-spin" />
              ) : (
                <RiDownload2Line className="h-4 w-4" />
              )}
              Download
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatBytes, formatDuration } from '@/lib/formatters'
import { formatRelativeTime } from '@/lib/date'
import {
  RiDownload2Line,
  RiLoaderLine,
  RiShieldCheckLine,
  RiCloseCircleLine,
} from '@remixicon/react'
import type { BackupJob, BackupFileVerification } from '@/types'
import { verifyBackupFile } from '@/services/verify-backup-file'
import { listBackupVerifications } from '@/services/list-backup-verifications'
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
  const [verifications, setVerifications] = React.useState<BackupFileVerification[]>([])
  const [loadingHistory, setLoadingHistory] = React.useState(false)
  const [verifying, setVerifying] = React.useState(false)

  const fetchHistory = React.useCallback(async () => {
    setLoadingHistory(true)
    try {
      const data = await listBackupVerifications(job.id)
      setVerifications(data)
    } catch {
      toast.error('Failed to load verification history')
    } finally {
      setLoadingHistory(false)
    }
  }, [job.id])

  React.useEffect(() => {
    if (open && job.status === 'success') {
      Promise.resolve().then(() => {
        fetchHistory()
      })
    }
  }, [open, job.status, fetchHistory])

  const handleVerify = async () => {
    setVerifying(true)
    try {
      const result = await verifyBackupFile(job.id)
      if (result.success && result.verification) {
        if (result.verification.status === 'success') {
          toast.success('Backup file verified successfully')
        } else {
          toast.error(result.verification.errorMessage || 'Backup file verification failed')
        }
        fetchHistory()
      } else {
        toast.error(result.error || 'Failed to verify backup file')
      }
    } catch {
      toast.error('Failed to verify backup file')
    } finally {
      setVerifying(false)
    }
  }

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
      <DialogContent aria-describedby={undefined} className="sm:max-w-[500px]">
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
            ) : job.triggeredBy === 'scheduled' ? (
              <Badge variant="info">Scheduled</Badge>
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

        {/* Verification History Section */}
        {job.status === 'success' && (
          <div className="border-t pt-4 space-y-3">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <RiShieldCheckLine className="h-4 w-4 text-primary" />
              Verification History
            </h4>

            {loadingHistory ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                <RiLoaderLine className="h-4 w-4 animate-spin" />
                Loading verification records...
              </div>
            ) : verifications.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-1">
                No verification history recorded for this backup.
              </p>
            ) : (
              <div className="max-h-[150px] overflow-y-auto border rounded-md divide-y bg-background/50">
                {verifications.map((ver) => (
                  <div
                    key={ver.id}
                    className="p-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-medium">
                        {ver.status === 'success' ? (
                          <span className="text-green-600 dark:text-green-400 flex items-center gap-1">
                            <RiShieldCheckLine className="h-3.5 w-3.5 fill-green-600/20" />
                            Verified Successfully
                          </span>
                        ) : (
                          <span className="text-destructive flex items-center gap-1">
                            <RiCloseCircleLine className="h-3.5 w-3.5 fill-destructive/20" />
                            Verification Failed
                          </span>
                        )}
                        <span className="text-muted-foreground text-[10px]">
                          via {ver.verifiedBy === 'user' ? 'manual check' : 'system'}
                        </span>
                      </div>

                      {ver.errorMessage && (
                        <p className="text-destructive font-mono text-[11px] leading-relaxed break-all">
                          {ver.errorMessage}
                        </p>
                      )}

                      {ver.status === 'success' && ver.fileSizeOnTarget !== null && (
                        <p className="text-muted-foreground text-[11px]">
                          Detected size: {formatBytes(ver.fileSizeOnTarget)}
                        </p>
                      )}
                    </div>

                    <span
                      className="text-[10px] text-muted-foreground shrink-0"
                      title={ver.verifiedAt}
                    >
                      {formatRelativeTime(ver.verifiedAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t mt-4">
          {job.status === 'success' && job.filePath && (
            <Button variant="outline" onClick={handleVerify} disabled={verifying || loadingHistory}>
              {verifying ? (
                <RiLoaderLine className="h-4 w-4 animate-spin" />
              ) : (
                <RiShieldCheckLine className="h-4 w-4" />
              )}
              Verify Now
            </Button>
          )}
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

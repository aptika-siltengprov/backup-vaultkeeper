import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { validateCron } from '@/lib/cron-validate'
import type { Project } from '@/features/projects'
import type { StorageTarget } from '../types'
import { updateProjectBackupConfig } from '../api/project-backup-api'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface BackupConfigDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: Project | null
  storageTargets: StorageTarget[]
  onSuccess: () => void
}

export function BackupConfigDialog({
  open,
  onOpenChange,
  project,
  storageTargets,
  onSuccess,
}: BackupConfigDialogProps) {
  const [url, setUrl] = useState('')
  const [defaultStorageTargetId, setDefaultStorageTargetId] = useState<string>('none')
  const [backupSchedule, setBackupSchedule] = useState('')
  const [expectedBackupIntervalHours, setExpectedBackupIntervalHours] = useState('')
  const [verificationSchedule, setVerificationSchedule] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [revealedToken, setRevealedToken] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (open && project) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUrl(project.url ?? '')
      setDefaultStorageTargetId(
        project.defaultStorageTargetId ? String(project.defaultStorageTargetId) : 'none',
      )
      setBackupSchedule(project.backupSchedule ?? '')
      setExpectedBackupIntervalHours(
        project.expectedBackupIntervalHours != null
          ? String(project.expectedBackupIntervalHours)
          : '',
      )
      setVerificationSchedule(project.verificationSchedule ?? '')
      setError(null)
    }
  }, [open, project])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!project) return

    const trimmedBackupSchedule = backupSchedule.trim()
    if (trimmedBackupSchedule && !validateCron(trimmedBackupSchedule)) {
      setError('Backup Schedule must be a valid 5-field UTC cron expression (e.g. 0 2 * * *)')
      return
    }

    const trimmedVerificationSchedule = verificationSchedule.trim()
    if (trimmedVerificationSchedule && !validateCron(trimmedVerificationSchedule)) {
      setError('Verification Schedule must be a valid 5-field UTC cron expression (e.g. 0 4 * * *)')
      return
    }

    setSaving(true)
    setError(null)

    const parsedInterval = expectedBackupIntervalHours.trim()
      ? Number(expectedBackupIntervalHours.trim())
      : null

    const result = await updateProjectBackupConfig(project.id, {
      url: url.trim() || null,
      defaultStorageTargetId:
        defaultStorageTargetId === 'none' ? null : Number(defaultStorageTargetId),
      backupSchedule: trimmedBackupSchedule || null,
      verificationSchedule: trimmedVerificationSchedule || null,
      expectedBackupIntervalHours: parsedInterval,
    })

    setSaving(false)
    if (!result.success) {
      setError(result.error)
      return
    }

    toast.success('Backup configuration saved')
    onSuccess()
    onOpenChange(false)
    if (result.triggerToken) {
      setRevealedToken(result.triggerToken)
      setCopied(false)
    }
  }

  const handleCopyToken = async () => {
    if (!revealedToken) return
    await navigator.clipboard.writeText(revealedToken)
    setCopied(true)
    toast.success('Trigger token copied')
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Backup Configuration</DialogTitle>
            <DialogDescription>
              Configure webhook URL, default storage target, and schedules for {project?.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="backup-webhook-url">Webhook URL</Label>
              <Input
                id="backup-webhook-url"
                type="url"
                placeholder="https://example.com"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Base URL only — <code>/api/backup/trigger</code> is appended automatically.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="backup-storage-target">Default Storage Target</Label>
              <Select value={defaultStorageTargetId} onValueChange={setDefaultStorageTargetId}>
                <SelectTrigger id="backup-storage-target">
                  <SelectValue placeholder="Select storage target" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {storageTargets.map((target) => (
                    <SelectItem
                      key={target.id}
                      value={String(target.id)}
                      disabled={target.type === 'sftp'}
                    >
                      {target.name}
                      {target.type === 'sftp' ? ' (Disabled)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="backup-schedule">Backup Schedule (UTC)</Label>
              <Input
                id="backup-schedule"
                placeholder="0 2 * * *"
                value={backupSchedule}
                onChange={(e) => setBackupSchedule(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="expected-backup-interval">Expected Backup Interval (hours)</Label>
              <Input
                id="expected-backup-interval"
                type="number"
                min="0.1"
                step="any"
                placeholder="24"
                value={expectedBackupIntervalHours}
                onChange={(e) => setExpectedBackupIntervalHours(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="verification-schedule">Verification Schedule (UTC)</Label>
              <Input
                id="verification-schedule"
                placeholder="0 4 * * *"
                value={verificationSchedule}
                onChange={(e) => setVerificationSchedule(e.target.value)}
              />
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={revealedToken !== null} onOpenChange={(o) => !o && setRevealedToken(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Trigger Token Generated</DialogTitle>
            <DialogDescription>
              Copy this trigger token now. For security, it will not be shown again.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-md border bg-muted p-3 font-mono text-sm">
            <span className="flex-1 break-all">{revealedToken}</span>
            <Button type="button" variant="ghost" size="sm" onClick={handleCopyToken}>
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setRevealedToken(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

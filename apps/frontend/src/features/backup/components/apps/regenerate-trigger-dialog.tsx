import * as React from 'react'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { regenerateProjectTriggerToken } from '../../api/project-backup-api'

interface ConfirmStepProps {
  appId: number
  onSuccess: (token: string) => void
}

function ConfirmStep({ appId, onSuccess }: ConfirmStepProps) {
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  async function handleRegenerate() {
    setServerError(null)
    setIsSubmitting(true)

    abortControllerRef.current = new AbortController()
    const result = await regenerateProjectTriggerToken(appId)
    abortControllerRef.current = null

    if (!result.success) {
      setServerError(result.error)
      toast.error(result.error || 'Failed to regenerate trigger token')
      setIsSubmitting(false)
      return
    }

    toast.success('Trigger token regenerated successfully')
    onSuccess(result.data.triggerToken)
  }

  return (
    <div className="space-y-4">
      <div
        role="alert"
        className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-900 rounded-md p-2.5"
      >
        This will invalidate the current trigger token. Apps using the old token won't receive
        trigger webhooks until updated.
      </div>

      {serverError && (
        <div
          role="alert"
          className="text-xs font-normal text-destructive bg-destructive/10 rounded-md p-2.5"
        >
          {serverError}
        </div>
      )}

      <DialogFooter className="gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={isSubmitting}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="button"
          variant="destructive"
          onClick={handleRegenerate}
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Regenerating...' : 'Regenerate'}
        </Button>
      </DialogFooter>
    </div>
  )
}

interface RevealStepProps {
  token: string
}

function RevealStep({ token }: RevealStepProps) {
  const [copiedStatus, setCopiedStatus] = React.useState<'idle' | 'success' | 'fallback'>('idle')
  const inputRef = React.useRef<HTMLInputElement>(null)

  async function handleCopy() {
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error('Clipboard API not supported')
      }
      await navigator.clipboard.writeText(token)
      setCopiedStatus('success')
      toast.success('Token copied to clipboard')
      setTimeout(() => setCopiedStatus('idle'), 2000)
    } catch {
      inputRef.current?.select()
      setCopiedStatus('fallback')
      toast.error('Failed to copy automatically')
      setTimeout(() => setCopiedStatus('idle'), 4000)
    }
  }

  return (
    <div className="space-y-4">
      <div
        role="alert"
        className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-900 rounded-md p-2.5"
      >
        Copy this token now. You won't be able to see it again.
      </div>
      <div className="space-y-1">
        <Input
          ref={inputRef}
          value={token}
          readOnly
          onFocus={(e) => e.target.select()}
          className="font-mono text-xs"
        />
        {copiedStatus === 'fallback' && (
          <p className="text-[10px] text-destructive font-medium">
            Failed to copy automatically. Please copy the selected text manually (Ctrl+C / Cmd+C).
          </p>
        )}
      </div>
      <DialogFooter className="gap-2 sm:gap-0">
        <Button onClick={handleCopy} variant="outline">
          {copiedStatus === 'success'
            ? 'Copied!'
            : copiedStatus === 'fallback'
              ? 'Copy manually'
              : 'Copy to clipboard'}
        </Button>
        <DialogClose asChild>
          <Button type="button">Done</Button>
        </DialogClose>
      </DialogFooter>
    </div>
  )
}

interface RegenerateTriggerDialogProps {
  appId: number
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RegenerateTriggerDialog({
  appId,
  open,
  onOpenChange,
}: RegenerateTriggerDialogProps) {
  const router = useRouter()
  const [mode, setMode] = React.useState<'confirm' | 'reveal'>('confirm')
  const [token, setToken] = React.useState<string | null>(null)
  const tokenGeneratedRef = React.useRef(false)

  function handleOpenChange(newOpen: boolean) {
    if (!newOpen) {
      if (tokenGeneratedRef.current) {
        router.invalidate()
        tokenGeneratedRef.current = false
      }
      setToken(null)
      setMode('confirm')
    }
    onOpenChange(newOpen)
  }

  function handleTokenGenerated(newToken: string) {
    setToken(newToken)
    setMode('reveal')
    tokenGeneratedRef.current = true
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Regenerate Trigger Token</DialogTitle>
        </DialogHeader>
        {mode === 'confirm' ? (
          <ConfirmStep appId={appId} onSuccess={handleTokenGenerated} />
        ) : token ? (
          <RevealStep token={token} />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { RiAddLine, RiDeleteBinLine, RiEditLine, RiKey2Line } from '@remixicon/react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { deleteGitCredential, fetchGitCredentials } from '../api/git-credentials-api'
import type { GitCredential } from '../types/git-credential-types'
import { GitCredentialForm } from './git-credential-form'

interface GitCredentialsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function GitCredentialsDialog({ open, onOpenChange }: GitCredentialsDialogProps) {
  const [credentials, setCredentials] = useState<GitCredential[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed')
  const [editing, setEditing] = useState<GitCredential | null>(null)
  const [deletingTarget, setDeletingTarget] = useState<GitCredential | null>(null)
  const [deleting, setDeleting] = useState(false)

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setFormMode('closed')
      setEditing(null)
    } else {
      setLoading(true)
      setError(null)
    }
    onOpenChange(nextOpen)
  }

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    let active = true
    fetchGitCredentials(controller.signal)
      .then((items) => {
        if (!active) return
        setCredentials(items)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return
        setError(err instanceof Error ? err.message : 'Failed to load Git credentials')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [open])

  function handleSaved(saved: GitCredential) {
    setCredentials((prev) => {
      const exists = prev.some((item) => item.id === saved.id)
      const next = exists
        ? prev.map((item) => (item.id === saved.id ? saved : item))
        : [...prev, saved]
      return next.sort((a, b) => a.label.localeCompare(b.label))
    })
    setFormMode('closed')
    setEditing(null)
  }

  async function handleConfirmDelete() {
    if (!deletingTarget) return
    setDeleting(true)
    try {
      const result = await deleteGitCredential(deletingTarget.id)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      setCredentials((prev) => prev.filter((item) => item.id !== deletingTarget.id))
      toast.success('Git credential deleted')
      setDeletingTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RiKey2Line className="size-4" />
              Git Credentials
            </DialogTitle>
            <DialogDescription>
              Store reusable HTTPS Personal Access Tokens encrypted at rest. Tokens are masked after
              saving and can be rotated here.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {formMode !== 'closed' ? (
              <GitCredentialForm
                key={editing?.id ?? 'new'}
                credential={formMode === 'edit' ? editing : null}
                onSaved={handleSaved}
                onCancel={() => {
                  setFormMode('closed')
                  setEditing(null)
                }}
              />
            ) : (
              <div className="flex justify-end">
                <Button size="sm" onClick={() => setFormMode('create')}>
                  <RiAddLine className="size-4" />
                  Add Credential
                </Button>
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}

            {loading ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Loading credentials...
              </p>
            ) : credentials.length === 0 ? (
              <div className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                No Git credentials saved yet.
              </div>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {credentials.map((cred) => (
                  <li key={cred.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{cred.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {cred.username ? `${cred.username} · ` : ''}
                        <span className="font-mono">{cred.tokenMasked}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${cred.label}`}
                        onClick={() => {
                          setEditing(cred)
                          setFormMode('edit')
                        }}
                      >
                        <RiEditLine className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${cred.label}`}
                        onClick={() => setDeletingTarget(cred)}
                      >
                        <RiDeleteBinLine className="size-4 text-destructive" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeletingTarget(null)
        }}
        title="Delete Git Credential"
        description={`Delete "${deletingTarget?.label ?? ''}"?`}
        confirmText="Delete"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  )
}

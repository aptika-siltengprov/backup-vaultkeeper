import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { RiCheckLine, RiFileCopyLine } from '@remixicon/react'
import { toast } from 'sonner'
import { createAgentKey } from '../../api/agent-keys-api'
import type { CreateAgentKeyPayload, CreatedAgentKey } from '../../types/agent-key'
import type { Project } from '../../types/project'

interface CreateAgentKeyDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: Project[]
  onCreated: () => void
}

export function CreateAgentKeyDialog({
  open,
  onOpenChange,
  projects,
  onCreated,
}: CreateAgentKeyDialogProps) {
  const [label, setLabel] = useState('')
  const [expiryPreset, setExpiryPreset] = useState('86400')
  const [customExpiresAt, setCustomExpiresAt] = useState('')
  const [selectedProjectIds, setSelectedProjectIds] = useState<number[]>([])
  const [useCustomRateLimit, setUseCustomRateLimit] = useState(false)
  const [rateLimitMax, setRateLimitMax] = useState('3000')
  const [rateLimitWindowSeconds, setRateLimitWindowSeconds] = useState('900')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdKey, setCreatedKey] = useState<CreatedAgentKey | null>(null)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  const resetForm = () => {
    setLabel('')
    setExpiryPreset('86400')
    setCustomExpiresAt('')
    setSelectedProjectIds([])
    setUseCustomRateLimit(false)
    setRateLimitMax('3000')
    setRateLimitWindowSeconds('900')
    setError(null)
    setCreatedKey(null)
    setCopied(false)
    setCopyFailed(false)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm()
    }
    onOpenChange(nextOpen)
  }

  const toggleProject = (projectId: number) => {
    setSelectedProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId],
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const payload: CreateAgentKeyPayload = {
        label: label.trim(),
        ...(expiryPreset === 'custom'
          ? { expiresAt: new Date(customExpiresAt).toISOString() }
          : { expiresInSeconds: Number(expiryPreset) }),
        ...(selectedProjectIds.length > 0 ? { projectIds: selectedProjectIds } : {}),
        ...(useCustomRateLimit
          ? {
              rateLimitMax: Number(rateLimitMax),
              rateLimitWindowSeconds: Number(rateLimitWindowSeconds),
            }
          : {}),
      }
      const result = await createAgentKey(payload)
      setCreatedKey(result)
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create agent key')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopy = async () => {
    if (!createdKey) return
    try {
      await navigator.clipboard.writeText(createdKey.key)
      setCopied(true)
      setCopyFailed(false)
      toast.success('Agent key copied to clipboard')
    } catch {
      setCopyFailed(true)
      toast.error('Failed to copy automatically')
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {createdKey ? (
          <>
            <DialogHeader>
              <DialogTitle>Agent Key Created</DialogTitle>
              <DialogDescription>
                Copy this temporary key now. For security, it will not be shown again.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={createdKey.key}
                  aria-label="Generated agent key"
                  className="font-mono text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Copy to clipboard"
                  onClick={handleCopy}
                >
                  {copied ? (
                    <RiCheckLine className="size-4" />
                  ) : (
                    <RiFileCopyLine className="size-4" />
                  )}
                </Button>
              </div>
              {copyFailed && (
                <p className="text-xs text-destructive">
                  Failed to copy automatically. Please copy the selected key manually (Ctrl+C /
                  Cmd+C).
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" onClick={() => handleOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Create Agent Key</DialogTitle>
              <DialogDescription>
                Issue a temporary bearer key for an AI agent to interact with Tasks.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="agent-key-label">Label</Label>
                <Input
                  id="agent-key-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Coding Agent"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="agent-key-expiry">Expiration</Label>
                <Select value={expiryPreset} onValueChange={setExpiryPreset}>
                  <SelectTrigger id="agent-key-expiry">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3600">1 hour</SelectItem>
                    <SelectItem value="86400">24 hours</SelectItem>
                    <SelectItem value="604800">7 days</SelectItem>
                    <SelectItem value="2592000">30 days</SelectItem>
                    <SelectItem value="custom">Custom date &amp; time</SelectItem>
                  </SelectContent>
                </Select>
                {expiryPreset === 'custom' && (
                  <Input
                    type="datetime-local"
                    aria-label="Custom expiration date"
                    value={customExpiresAt}
                    onChange={(e) => setCustomExpiresAt(e.target.value)}
                    required
                  />
                )}
              </div>

              {projects.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Project Scope (optional — leave unchecked for all active projects)</Label>
                  <div className="max-h-32 space-y-1.5 overflow-y-auto rounded-md border p-2">
                    {projects.map((project) => (
                      <label
                        key={project.id}
                        className="flex cursor-pointer items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={selectedProjectIds.includes(project.id)}
                          onCheckedChange={() => toggleProject(project.id)}
                        />
                        <span>{project.name}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          ({project.key})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={useCustomRateLimit}
                    onCheckedChange={(checked) => setUseCustomRateLimit(Boolean(checked))}
                  />
                  <span>Custom rate limit (default: 2000 req / 900s)</span>
                </label>
                {useCustomRateLimit && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="agent-key-rl-max" className="text-xs">
                        Max Requests (1–10000)
                      </Label>
                      <Input
                        id="agent-key-rl-max"
                        type="number"
                        min={1}
                        max={10000}
                        value={rateLimitMax}
                        onChange={(e) => setRateLimitMax(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="agent-key-rl-win" className="text-xs">
                        Window Seconds (10–86400)
                      </Label>
                      <Input
                        id="agent-key-rl-win"
                        type="number"
                        min={10}
                        max={86400}
                        value={rateLimitWindowSeconds}
                        onChange={(e) => setRateLimitWindowSeconds(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Creating...' : 'Create Key'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

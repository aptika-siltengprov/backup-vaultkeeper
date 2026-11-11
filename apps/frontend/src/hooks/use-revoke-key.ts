import * as React from 'react'
import { revokeAppKey } from '@/services/revoke-app-key'
import { toast } from 'sonner'

interface UseRevokeKeyOptions<T> {
  onSuccess?: () => void | Promise<void>
  getAppId: (target: T) => number
}

export function useRevokeKey<T extends { id: number; label: string }>({
  onSuccess,
  getAppId,
}: UseRevokeKeyOptions<T>) {
  const [revokeTarget, setRevokeTarget] = React.useState<T | null>(null)
  const [revokeError, setRevokeError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  const handleRevokeConfirm = React.useCallback(async () => {
    if (!revokeTarget) return

    setRevokeError(null)
    setLoading(true)
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    abortControllerRef.current = new AbortController()

    try {
      const appId = getAppId(revokeTarget)
      const result = await revokeAppKey({
        appId,
        keyId: revokeTarget.id,
        signal: abortControllerRef.current.signal,
      })

      if (!result.success) {
        setRevokeError(result.error)
        toast.error(result.error || 'Failed to revoke key')
        setLoading(false)
        return
      }

      toast.success('Key revoked successfully')
      setRevokeTarget(null)
      if (onSuccess) {
        await onSuccess()
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // Ignored
      } else {
        const msg = err instanceof Error ? err.message : 'An error occurred'
        setRevokeError(msg)
        toast.error(msg)
      }
    } finally {
      abortControllerRef.current = null
      setLoading(false)
    }
  }, [revokeTarget, getAppId, onSuccess])

  const handleRevokeDialogOpenChange = React.useCallback(
    (open: boolean) => {
      if (loading) return
      if (!open) {
        setRevokeTarget(null)
        setRevokeError(null)
      }
    },
    [loading],
  )

  const initiateRevoke = React.useCallback((target: T) => {
    setRevokeTarget(target)
    setRevokeError(null)
  }, [])

  return {
    revokeTarget,
    setRevokeTarget,
    revokeError,
    setRevokeError,
    loading,
    initiateRevoke,
    handleRevokeConfirm,
    handleRevokeDialogOpenChange,
  }
}

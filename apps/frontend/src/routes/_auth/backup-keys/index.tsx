import { useCallback, useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { fetchGlobalKeys, revokeAppKey, type GlobalAppKey } from '@/features/backup'
import { DataTable } from '@/components/shared/data-table'
import { Button } from '@/components/ui/button'
import { usePageHeader } from '@/hooks/use-page-header'

export const Route = createFileRoute('/_auth/backup-keys/')({
  component: BackupKeysPage,
})

export function BackupKeysPage() {
  const [keys, setKeys] = useState<GlobalAppKey[]>([])
  const [loading, setLoading] = useState(true)

  const loadKeys = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchGlobalKeys()
      setKeys(data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadKeys()
  }, [loadKeys])

  const handleRevoke = useCallback(
    async (appId: number, keyId: number) => {
      await revokeAppKey({ appId, keyId })
      void loadKeys()
    },
    [loadKeys],
  )

  const columns = useMemo<ColumnDef<GlobalAppKey>[]>(
    () => [
      {
        accessorKey: 'appName',
        header: 'Project',
        cell: ({ row }) => (
          <Link
            to="/projects/$projectId"
            params={{ projectId: String(row.original.appId) }}
            search={{ tab: 'backups' }}
            className="font-medium hover:underline"
          >
            {row.original.appName}
          </Link>
        ),
      },
      {
        accessorKey: 'label',
        header: 'Label',
      },
      {
        accessorKey: 'keyPrefix',
        header: 'Prefix',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.keyPrefix}...</span>,
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void handleRevoke(row.original.appId, row.original.id)}
          >
            Revoke
          </Button>
        ),
      },
    ],
    [handleRevoke],
  )

  usePageHeader({
    title: 'Global Backup Keys',
    description: 'View and revoke backup API keys across all projects',
  })

  return (
    <div className="space-y-4">
      {loading ? (
        <div className="text-sm text-muted-foreground">Loading...</div>
      ) : (
        <DataTable columns={columns} data={keys} />
      )}
    </div>
  )
}

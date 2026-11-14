import * as React from 'react'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  RiDeleteBinLine,
  RiDownloadLine,
  RiEyeLine,
  RiFileCopyLine,
  RiLayoutColumnLine,
  RiPlayLine,
  RiSparklingLine,
} from '@remixicon/react'
import { toast } from 'sonner'
import { TableActions, type TableAction, type TableActionMode } from './table-actions'
interface DemoResource {
  id: string
  name: string
  target: string
  status: 'active' | 'syncing' | 'idle' | 'degraded'
  size: string
  lastBackup: string
  selected?: boolean
}

const DEMO_ROWS: DemoResource[] = [
  {
    id: 'res-01',
    name: 'Production PostgreSQL Database',
    target: 'AWS S3 Primary (us-east-1)',
    status: 'active',
    size: '2.4 TB',
    lastBackup: '10 min ago',
  },
  {
    id: 'res-02',
    name: 'Redis Session Cache Cluster',
    target: 'SFTP Mirror (Frankfurt)',
    status: 'syncing',
    size: '480 MB',
    lastBackup: '1 hour ago',
  },
  {
    id: 'res-03',
    name: 'Elasticsearch Log Archive',
    target: 'Local Disk Vault (/mnt/backups)',
    status: 'active',
    size: '1.2 TB',
    lastBackup: '3 hours ago',
    selected: true,
  },
  {
    id: 'res-04',
    name: 'Docker Container Registry',
    target: 'AWS S3 Glacier (Cold Storage)',
    status: 'idle',
    size: '85 GB',
    lastBackup: '1 day ago',
  },
  {
    id: 'res-05',
    name: 'Customer Identity Auth Vault',
    target: 'SFTP Mirror (Amsterdam)',
    status: 'degraded',
    size: '12 GB',
    lastBackup: '2 days ago',
  },
]

export function TableActionsDemo() {
  const [mode, setMode] = React.useState<TableActionMode>('fixed')
  const [lastEvent, setLastEvent] = React.useState<string>(
    'Hover or click actions to inspect behavior. Row click vs Action click propagation is isolated.',
  )

  const handleRowClick = (item: DemoResource) => {
    const msg = `Row clicked: ${item.name}`
    setLastEvent(msg)
    toast.info(msg)
  }

  const actions: TableAction<DemoResource>[] = [
    {
      key: 'run',
      label: 'Run Backup',
      icon: RiPlayLine,
      disabled: (row) => row.status === 'idle',
      onClick: (row) => {
        const msg = `Triggered backup for "${row.name}"`
        setLastEvent(`Action clicked: ${msg}`)
        toast.success(msg)
      },
    },
    {
      key: 'view',
      label: 'View Details',
      icon: RiEyeLine,
      onClick: (row) => {
        const msg = `Viewing details for "${row.name}"`
        setLastEvent(`Action clicked: ${msg}`)
        toast.info(msg)
      },
    },
    {
      key: 'copy',
      label: 'Copy Target Path',
      icon: RiFileCopyLine,
      onClick: (row) => {
        const msg = `Copied target path: ${row.target}`
        setLastEvent(`Action clicked: ${msg}`)
        toast.success(msg)
      },
    },
    {
      key: 'download',
      label: 'Download Archive',
      icon: RiDownloadLine,
      onClick: (row) => {
        const msg = `Downloading archive for "${row.name}"`
        setLastEvent(`Action clicked: ${msg}`)
        toast.info(msg)
      },
    },
    {
      key: 'delete',
      label: 'Purge Backup',
      icon: RiDeleteBinLine,
      variant: 'danger',
      onClick: (row) => {
        const msg = `Purge requested for "${row.name}"`
        setLastEvent(`Action clicked (Danger): ${msg}`)
        toast.error(msg)
      },
    },
  ]

  return (
    <div className="space-y-4">
      {/* Mode Switcher Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Display Mode:
          </span>
          <div className="inline-flex rounded-none border border-border p-0.5 bg-muted/30">
            <Button
              type="button"
              size="xs"
              variant={mode === 'normal' ? 'default' : 'ghost'}
              className="rounded-none gap-1.5"
              onClick={() => setMode('normal')}
              aria-pressed={mode === 'normal'}
            >
              <RiLayoutColumnLine className="size-3.5" />
              Normal (Dedicated Column)
            </Button>
            <Button
              type="button"
              size="xs"
              variant={mode === 'fixed' ? 'default' : 'ghost'}
              className="rounded-none gap-1.5"
              onClick={() => setMode('fixed')}
              aria-pressed={mode === 'fixed'}
            >
              <RiSparklingLine className="size-3.5" />
              Fixed (Gmail-Style Hover)
            </Button>
          </div>
        </div>

        <div className="text-xs text-muted-foreground font-mono">
          {mode === 'normal'
            ? 'Normal: Actions occupy dedicated column space (always visible).'
            : 'Fixed: Zero layout shift; actions overlay right cells on hover with --row-bg gradient.'}
        </div>
      </div>

      {/* 5-Row Demo Table */}
      <div className="border rounded-xl bg-background overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">ID</TableHead>
              <TableHead>Resource Name</TableHead>
              <TableHead>Storage Target</TableHead>
              <TableHead className="w-24">Status</TableHead>
              <TableHead className="w-24 text-right">Size</TableHead>
              <TableHead className="w-32 text-right">Last Backup</TableHead>
              {mode === 'normal' && <TableHead className="w-32 text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {DEMO_ROWS.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.selected ? 'selected' : undefined}
                className="cursor-pointer"
                onClick={() => handleRowClick(row)}
              >
                <TableCell className="font-mono text-xs text-muted-foreground">{row.id}</TableCell>
                <TableCell className="font-medium">
                  {row.name}
                  {row.selected && (
                    <span className="ml-2 text-xs text-muted-foreground font-normal">
                      (Selected Row)
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground font-mono text-xs">
                  {row.target}
                </TableCell>
                <TableCell>
                  <StatusBadge
                    status={
                      row.status === 'active'
                        ? 'success'
                        : row.status === 'syncing'
                          ? 'info'
                          : row.status === 'degraded'
                            ? 'destructive'
                            : 'muted'
                    }
                  >
                    {row.status}
                  </StatusBadge>
                </TableCell>
                <TableCell className="text-right font-mono text-xs">{row.size}</TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  {row.lastBackup}
                </TableCell>

                {/* In Normal mode: dedicated cell.
                    In Fixed mode: 0-width cell holding the absolute gradient overlay */}
                {mode === 'normal' ? (
                  <TableCell className="text-right p-2">
                    <TableActions row={row} actions={actions} mode="normal" maxVisible={3} />
                  </TableCell>
                ) : (
                  <TableCell className="w-0 p-0 border-0 overflow-visible relative">
                    <TableActions row={row} actions={actions} mode="fixed" maxVisible={3} />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Interactive feedback panel */}
      <div className="flex items-center justify-between p-2.5 bg-muted/40 text-xs border rounded-lg font-mono">
        <span className="text-muted-foreground">Last Interaction:</span>
        <span className="font-semibold text-foreground truncate max-w-xl">{lastEvent}</span>
      </div>
    </div>
  )
}

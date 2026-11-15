import { TableActionsDemo } from '@/components/shared/table-actions-demo'
import { TableActions } from '@/components/shared/table-actions'
import { DataTable } from '@/components/shared/data-table'
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import {
  SavedPerspectivePills,
  type PerspectiveViewItem,
} from '@/components/shared/saved-perspective-pills'
import { FilterPill, type FilterPillOption } from '@/components/shared/filter-pill'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import { TriggerBadge } from '@/components/shared/trigger-badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ComponentShowcase, SectionCard } from './section-card'
import {
  RiCloseCircleLine,
  RiDatabase2Line,
  RiDeleteBinLine,
  RiDownloadLine,
  RiFilter3Line,
  RiFlashlightLine,
  RiHardDrive2Line,
  RiLayoutGridLine,
  RiPlayLine,
  RiRefreshLine,
  RiServerLine,
} from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'
import * as React from 'react'

interface SampleBackupRecord {
  id: string
  jobKey: string
  appName: string
  target: string
  status: 'completed' | 'failed' | 'in_progress'
  triggeredBy: 'manual' | 'scheduled' | 'self'
  size: string
  duration: string
  createdAt: string
}

const SAMPLE_DATA: SampleBackupRecord[] = [
  {
    id: '1',
    jobKey: 'job-98a1-001',
    appName: 'Postgres Production DB',
    target: 'AWS S3 (us-east-1)',
    status: 'completed',
    triggeredBy: 'scheduled',
    size: '1.42 GB',
    duration: '42s',
    createdAt: '2026-11-13 02:00:15',
  },
  {
    id: '2',
    jobKey: 'job-98a1-002',
    appName: 'Redis Cache Snapshot',
    target: 'SFTP Primary Server',
    status: 'completed',
    triggeredBy: 'manual',
    size: '284 MB',
    duration: '12s',
    createdAt: '2026-11-13 04:30:00',
  },
  {
    id: '3',
    jobKey: 'job-98a1-003',
    appName: 'Static Assets & Uploads',
    target: 'Cloudflare R2 Bucket',
    status: 'completed',
    triggeredBy: 'self',
    size: '8.10 GB',
    duration: '3m 15s',
    createdAt: '2026-11-12 23:00:10',
  },
  {
    id: '4',
    jobKey: 'job-98a1-004',
    appName: 'Analytics Clickhouse DB',
    target: 'AWS S3 (us-east-1)',
    status: 'failed',
    triggeredBy: 'scheduled',
    size: '0 B',
    duration: '5s',
    createdAt: '2026-11-12 18:00:00',
  },
  {
    id: '5',
    jobKey: 'job-98a1-005',
    appName: 'Customer Vault Backups',
    target: 'Local Vault /var/backups',
    status: 'completed',
    triggeredBy: 'scheduled',
    size: '512 MB',
    duration: '24s',
    createdAt: '2026-11-12 12:00:22',
  },
  {
    id: '6',
    jobKey: 'job-98a1-006',
    appName: 'GitLab Archive Exports',
    target: 'SFTP Offsite Storage',
    status: 'completed',
    triggeredBy: 'manual',
    size: '3.65 GB',
    duration: '1m 45s',
    createdAt: '2026-11-12 06:15:00',
  },
  {
    id: '7',
    jobKey: 'job-98a1-007',
    appName: 'Staging Environment DB',
    target: 'AWS S3 (eu-central-1)',
    status: 'completed',
    triggeredBy: 'self',
    size: '410 MB',
    duration: '18s',
    createdAt: '2026-11-11 20:00:00',
  },
  {
    id: '8',
    jobKey: 'job-98a1-008',
    appName: 'Auth & Better-SQLite Sync',
    target: 'Local Vault /var/backups',
    status: 'completed',
    triggeredBy: 'scheduled',
    size: '45 MB',
    duration: '3s',
    createdAt: '2026-11-11 14:00:05',
  },
]

export function TablesSection() {
  const columns = React.useMemo<ColumnDef<SampleBackupRecord>[]>(
    () => [
      {
        accessorKey: 'jobKey',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Job Key" />,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">{row.original.jobKey}</span>
        ),
      },
      {
        accessorKey: 'appName',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Application" />,
        cell: ({ row }) => (
          <span className="font-medium text-foreground">{row.original.appName}</span>
        ),
      },
      {
        accessorKey: 'target',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Target" />,
        cell: ({ row }) => <span className="text-muted-foreground">{row.original.target}</span>,
      },
      {
        accessorKey: 'status',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
        cell: ({ row }) => {
          const status = row.original.status
          if (status === 'completed') {
            return <StatusBadge status="success">Completed</StatusBadge>
          }
          if (status === 'failed') {
            return <StatusBadge status="destructive">Failed</StatusBadge>
          }
          return <Badge variant="secondary">In Progress</Badge>
        },
      },
      {
        accessorKey: 'triggeredBy',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Trigger" />,
        cell: ({ row }) => <TriggerBadge triggeredBy={row.original.triggeredBy} />,
      },
      {
        accessorKey: 'size',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Payload Size" />,
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.size}</span>,
      },
      {
        accessorKey: 'duration',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Duration" />,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">{row.original.duration}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        meta: {
          className: 'w-1 text-right',
        },
        cell: ({ row }) => (
          <TableActions
            row={row.original}
            mode="normal"
            actions={[
              {
                key: 'run-again',
                label: 'Run Again',
                icon: RiPlayLine,
                onClick: () => {},
              },
              {
                key: 'download-log',
                label: 'Download Log',
                icon: RiDownloadLine,
                onClick: () => {},
              },
              {
                key: 'purge-backup',
                label: 'Purge Backup',
                icon: RiDeleteBinLine,
                variant: 'danger',
                onClick: () => {},
              },
            ]}
          />
        ),
      },
    ],
    [],
  )

  const [perspectiveViews, setPerspectiveViews] = React.useState<PerspectiveViewItem[]>([
    {
      id: 'all',
      name: 'All Backups',
      icon: RiLayoutGridLine,
      badge: SAMPLE_DATA.length,
      badgeVariant: 'secondary',
      isFavorite: true,
      description: 'Showing all backup snapshots across all connected targets and apps',
    },
    {
      id: 'failed',
      name: 'Failed Backups',
      icon: RiCloseCircleLine,
      badge: `${SAMPLE_DATA.filter((d) => d.status === 'failed').length} Critical`,
      badgeVariant: 'destructive',
      isFavorite: true,
      description: 'Backups in failed state requiring operator inspection or manual retry',
    },
    {
      id: 's3-vault',
      name: 'AWS S3 Target',
      icon: RiDatabase2Line,
      badge: SAMPLE_DATA.filter((d) => d.target.includes('S3')).length,
      badgeVariant: 'outline',
      isFavorite: true,
      description: 'Snapshots uploaded directly to Amazon AWS S3 bucket storage',
    },
    {
      id: 'manual',
      name: 'Manual Triggers',
      icon: RiFlashlightLine,
      badge: SAMPLE_DATA.filter((d) => d.triggeredBy === 'manual').length,
      badgeVariant: 'outline',
      isFavorite: false,
      description: 'Backups triggered manually by operators via CLI or UI console',
    },
    {
      id: 'large',
      name: 'Heavy (> 1 GB)',
      icon: RiServerLine,
      badge: SAMPLE_DATA.filter((d) => d.size.includes('GB')).length,
      badgeVariant: 'outline',
      isFavorite: false,
      description: 'High-volume production database dumps and large archive files',
    },
  ])

  const [activePerspectiveId, setActivePerspectiveId] = React.useState<string>('all')

  // Filter Pill criteria states (Trigger Mode set as default: 'scheduled')
  const [searchQuery, setSearchQuery] = React.useState<string>('')
  const [selectedStatuses, setSelectedStatuses] = React.useState<string[]>([])
  const [selectedTrigger, setSelectedTrigger] = React.useState<string>('scheduled')
  const [selectedTargets, setSelectedTargets] = React.useState<string[]>([])

  const statusOptions: FilterPillOption[] = [
    {
      value: 'completed',
      label: 'Completed',
      badge: SAMPLE_DATA.filter((d) => d.status === 'completed').length,
    },
    {
      value: 'failed',
      label: 'Failed',
      icon: RiCloseCircleLine,
      badge: SAMPLE_DATA.filter((d) => d.status === 'failed').length,
      description: 'Requires attention',
    },
    {
      value: 'in_progress',
      label: 'In Progress',
      badge: SAMPLE_DATA.filter((d) => d.status === 'in_progress').length,
    },
  ]

  const triggerOptions: FilterPillOption[] = [
    { value: 'scheduled', label: 'Cron / Scheduled', icon: RiRefreshLine },
    { value: 'manual', label: 'Manual Trigger', icon: RiFlashlightLine },
    { value: 'self', label: 'System Self', icon: RiServerLine },
  ]

  const targetOptions: FilterPillOption[] = [
    {
      value: 'AWS S3 (us-east-1)',
      label: 'AWS S3 (us-east-1)',
      icon: RiDatabase2Line,
      badge: 'S3',
    },
    {
      value: 'SFTP Primary Server',
      label: 'SFTP Primary Server',
      icon: RiServerLine,
      badge: 'SFTP',
    },
    {
      value: 'Cloudflare R2 Bucket',
      label: 'Cloudflare R2 Bucket',
      icon: RiDatabase2Line,
      badge: 'R2',
    },
    {
      value: 'Local Vault /var/backups',
      label: 'Local Vault /var/backups',
      icon: RiHardDrive2Line,
      badge: 'Local',
    },
    {
      value: 'SFTP Offsite Storage',
      label: 'SFTP Offsite Storage',
      icon: RiServerLine,
      badge: 'SFTP',
    },
    {
      value: 'AWS S3 (eu-central-1)',
      label: 'AWS S3 (eu-central-1)',
      icon: RiDatabase2Line,
      badge: 'S3',
    },
  ]

  const filteredData = React.useMemo(() => {
    let result = SAMPLE_DATA

    // 1. Perspective filter
    switch (activePerspectiveId) {
      case 'failed':
        result = result.filter((d) => d.status === 'failed')
        break
      case 's3-vault':
        result = result.filter((d) => d.target.includes('S3'))
        break
      case 'manual':
        result = result.filter((d) => d.triggeredBy === 'manual')
        break
      case 'large':
        result = result.filter((d) => d.size.includes('GB'))
        break
      case 'all':
      default:
        break
    }

    // 2. Multiple-select status filter
    if (selectedStatuses.length > 0) {
      result = result.filter((d) => selectedStatuses.includes(d.status))
    }

    // 3. Single-select trigger filter
    if (selectedTrigger) {
      result = result.filter((d) => d.triggeredBy === selectedTrigger)
    }

    // 4. Multiple-select searchable target filter
    if (selectedTargets.length > 0) {
      result = result.filter((d) => selectedTargets.includes(d.target))
    }

    // 5. Global search pill query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (d) =>
          d.appName.toLowerCase().includes(q) ||
          d.jobKey.toLowerCase().includes(q) ||
          d.target.toLowerCase().includes(q),
      )
    }

    return result
  }, [activePerspectiveId, selectedStatuses, selectedTrigger, selectedTargets, searchQuery])

  const hasActiveCriteria =
    selectedStatuses.length > 0 ||
    !!selectedTrigger ||
    selectedTargets.length > 0 ||
    !!searchQuery.trim()

  const handleResetCriteria = () => {
    setSearchQuery('')
    setSelectedStatuses([])
    setSelectedTrigger('')
    setSelectedTargets([])
  }

  const handleToggleFavorite = (viewId: string) => {
    setPerspectiveViews((prev) =>
      prev.map((v) => (v.id === viewId ? { ...v, isFavorite: !v.isFavorite } : v)),
    )
  }

  const handleSavePerspective = (name: string) => {
    setPerspectiveViews((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        name,
        icon: RiLayoutGridLine,
        badge: 'custom',
        badgeVariant: 'outline',
        isFavorite: false,
        description: `Custom saved operator view: ${name}`,
      },
    ])
  }

  return (
    <SectionCard
      id="section-tables"
      title="Tables & Data Display"
      description="Table primitives, row hover states, and full TanStack DataTable integration"
      badge="Table & DataTable"
    >
      <div className="space-y-8">
        <ComponentShowcase
          title="Static Table Primitives"
          description="Native table markup using Table, TableHeader, TableRow, TableHead, and TableCell"
          tags={['Table', 'Primitives', 'Selected Row']}
        >
          <div className="border rounded-xl bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[120px]">Target ID</TableHead>
                  <TableHead>Target Name</TableHead>
                  <TableHead>Driver</TableHead>
                  <TableHead>Health</TableHead>
                  <TableHead className="text-right">Total Stored</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-mono text-xs">tgt-01</TableCell>
                  <TableCell className="font-medium">Primary S3 Bucket</TableCell>
                  <TableCell className="text-muted-foreground">AWS SDK S3</TableCell>
                  <TableCell>
                    <StatusBadge status="success">Connected</StatusBadge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">1.84 TB</TableCell>
                </TableRow>
                <TableRow data-state="selected">
                  <TableCell className="font-mono text-xs">tgt-02</TableCell>
                  <TableCell className="font-medium">Secondary SFTP Mirror (Selected)</TableCell>
                  <TableCell className="text-muted-foreground">ssh2 / SFTP</TableCell>
                  <TableCell>
                    <StatusBadge status="success">Connected</StatusBadge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">480.2 GB</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-xs">tgt-03</TableCell>
                  <TableCell className="font-medium">Local Disk Vault</TableCell>
                  <TableCell className="text-muted-foreground">Local FS</TableCell>
                  <TableCell>
                    <StatusBadge status="muted">Offline</StatusBadge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">12.5 GB</TableCell>
                </TableRow>
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4}>Total Storage Capacity Configured</TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold">2.33 TB</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Interactive TanStack DataTable with Saved Perspective & Criteria Filter Pills"
          description="Integrated DataTable driven by Popover + Command Filter Pills with single/multi-select, live search, and icons paired with Saved Perspective Pills."
          tags={[
            'FilterPill',
            'SavedPerspectivePills',
            'Popover & Command',
            'Multi-Select',
            'DataTable',
          ]}
        >
          <div className="space-y-4">
            {/* Perspective Picker ribbon */}
            <SavedPerspectivePills
              views={perspectiveViews}
              activeViewId={activePerspectiveId}
              onSelectView={setActivePerspectiveId}
              onToggleFavorite={handleToggleFavorite}
              onSaveView={handleSavePerspective}
              variant="ribbon"
              showScopeDescriptor={false}
            />

            {/* Filter Pills row: Popover + Command criteria */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/40">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium shrink-0 mr-1">
                <RiFilter3Line className="size-3.5" />
                <span>Filters:</span>
              </div>

              {/* 1. Search Bar Filter Pill (default pill state, input inside popover) */}
              <SearchFilterPill
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search job key, app, target..."
                title="Search"
              />

              {/* 2. Multiple-select with icons & badges */}
              <FilterPill
                title="Status"
                options={statusOptions}
                mode="multiple"
                value={selectedStatuses}
                onChange={setSelectedStatuses}
                searchable={false}
              />

              {/* 3. Single-select with icons */}
              <FilterPill
                title="Trigger Mode"
                options={triggerOptions}
                mode="single"
                value={selectedTrigger}
                onChange={setSelectedTrigger}
                searchable={false}
              />

              {/* 4. Multiple-select with search and tags */}
              <FilterPill
                title="Storage Target"
                options={targetOptions}
                mode="multiple"
                value={selectedTargets}
                onChange={setSelectedTargets}
                searchable={true}
                searchPlaceholder="Search storage targets..."
              />

              {/* Reset button when active */}
              {hasActiveCriteria && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleResetCriteria}
                  className="h-7.5 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  Reset all
                </Button>
              )}
            </div>

            <DataTable columns={columns} data={filteredData} />
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="TableActions: Normal vs Fixed (Gmail-style) Hover Actions"
          description="Dual-mode action buttons with 150ms hover tooltips, 32x32px ghost triggers, maxVisible overflow dropdown, and seamless --row-bg horizontal gradient overlay matching normal, hover, and selected row states."
          tags={[
            'TableActions',
            'Gmail Hover',
            'Tooltips',
            'Dropdown Overflow',
            'Gradient Overlay',
          ]}
        >
          <TableActionsDemo />
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}

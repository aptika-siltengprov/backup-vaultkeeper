import { TableActionsDemo } from '@/components/shared/table-actions-demo'
import { TableActions } from '@/components/shared/table-actions'
import { DataTable } from '@/components/shared/data-table'
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { TriggerBadge } from '@/components/shared/trigger-badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { Badge } from '@/components/ui/badge'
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
import { RiDeleteBinLine, RiDownloadLine, RiPlayLine } from '@remixicon/react'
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
          title="Interactive TanStack DataTable"
          description="Complete DataTable with column sorting, live search filter, and pagination"
          tags={['@tanstack/react-table', 'DataTable', 'Sorting', 'Filter']}
        >
          <div className="space-y-2">
            <DataTable
              columns={columns}
              data={SAMPLE_DATA}
              searchableColumns={['appName', 'jobKey', 'target']}
            />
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

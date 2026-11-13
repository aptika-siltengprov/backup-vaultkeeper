import type { ColumnDef } from '@tanstack/react-table'
import type { UptimeMonitor } from '@/types/uptime'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { ActionMenu, type ActionMenuItem } from '@/components/shared/action-menu'
import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { HealthBadge } from '../../projects/-components/health-badge'
import { formatRelativeTime } from '@/lib/date'
import {
  RiAlertFill,
  RiEditLine,
  RiDeleteBinLine,
  RiPauseCircleLine,
  RiPlayCircleLine,
} from '@remixicon/react'

export interface ColumnsOptions {
  onEdit: (monitor: UptimeMonitor) => void
  onDelete: (monitor: UptimeMonitor) => void
  onTogglePause: (monitor: UptimeMonitor) => void
}

export function getColumns({
  onEdit,
  onDelete,
  onTogglePause,
}: ColumnsOptions): ColumnDef<UptimeMonitor>[] {
  return [
    {
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected() ||
            (table.getIsSomePageRowsSelected() && 'indeterminate')
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Select all"
          className="translate-y-[2px]"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label={`Select ${row.original.name}`}
          className="translate-y-[2px]"
        />
      ),
      enableSorting: false,
      enableHiding: false,
      meta: { className: 'w-10' },
    },
    {
      accessorKey: 'name',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Monitor" />,
      cell: ({ row }) => {
        const monitor = row.original
        return (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5 font-medium">
              <span>{monitor.name}</span>
              {monitor.isCritical && (
                <Badge
                  variant="destructive"
                  className="px-1.5 py-0 text-[10px] uppercase font-semibold tracking-wider"
                >
                  <RiAlertFill className="mr-0.5 size-3 inline" />
                  Critical
                </Badge>
              )}
            </div>
            <span className="text-xs text-muted-foreground font-mono">
              {monitor.type.toUpperCase()}
            </span>
          </div>
        )
      },
    },
    {
      accessorKey: 'state',
      header: ({ column }) => <DataTableColumnHeader column={column} title="State" />,
      cell: ({ row }) => <HealthBadge state={row.original.state} />,
      meta: { className: 'w-24' },
    },
    {
      id: 'projectService',
      header: 'Project / Service',
      cell: ({ row }) => {
        const monitor = row.original
        const project = monitor.projectName ?? 'Unknown'
        const service = monitor.serviceName ?? 'Unknown'
        return (
          <div className="text-sm">
            <span>
              {project} / {service}
            </span>
          </div>
        )
      },
    },
    {
      accessorKey: 'environment',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Env" />,
      cell: ({ row }) => {
        const env = row.original.environment
        if (!env) return <span className="text-xs text-muted-foreground">—</span>
        return (
          <Badge variant="outline" className="text-xs font-normal capitalize">
            {env}
          </Badge>
        )
      },
      meta: { className: 'w-24' },
    },
    {
      accessorKey: 'tags',
      header: 'Tags',
      enableSorting: false,
      cell: ({ row }) => {
        const tags = row.original.tags || []
        if (tags.length === 0) return <span className="text-xs text-muted-foreground">—</span>
        return (
          <div className="flex flex-wrap gap-1 max-w-[200px]">
            {tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="px-1.5 py-0 text-[11px]">
                {tag}
              </Badge>
            ))}
          </div>
        )
      },
    },
    {
      accessorKey: 'responseTimeMs',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Response" />,
      cell: ({ row }) => {
        const rt = row.original.responseTimeMs
        if (rt === null || rt === undefined) {
          return <span className="text-xs text-muted-foreground">—</span>
        }
        return <span className="text-sm tabular-nums font-mono">{Math.round(rt)} ms</span>
      },
      meta: { className: 'w-24' },
    },
    {
      accessorKey: 'lastCheckAt',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Last Check" />,
      cell: ({ row }) => {
        const dateStr = row.original.lastCheckAt
        if (!dateStr) return <span className="text-xs text-muted-foreground">—</span>
        return (
          <span className="text-xs text-muted-foreground" title={dateStr}>
            {formatRelativeTime(dateStr)}
          </span>
        )
      },
      meta: { className: 'w-32' },
    },
    {
      id: 'actions',
      enableSorting: false,
      cell: ({ row }) => {
        const monitor = row.original
        const isPaused = monitor.isPaused || monitor.state === 'PAUSED'
        const items: ActionMenuItem[] = [
          {
            label: isPaused ? 'Resume' : 'Pause',
            icon: isPaused ? RiPlayCircleLine : RiPauseCircleLine,
            onClick: () => onTogglePause(monitor),
          },
          {
            label: 'Edit',
            icon: RiEditLine,
            onClick: () => onEdit(monitor),
          },
          {
            label: 'Delete',
            icon: RiDeleteBinLine,
            variant: 'destructive',
            onClick: () => onDelete(monitor),
          },
        ]

        return <ActionMenu items={items} />
      },
    },
  ]
}

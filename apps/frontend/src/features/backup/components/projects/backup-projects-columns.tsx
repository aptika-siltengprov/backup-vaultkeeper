import type { ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { RiDeleteBinLine, RiEditLine, RiSettings3Line } from '@remixicon/react'
import { ProjectAvatar, type Project } from '@/features/projects'
import { Badge } from '@/components/ui/badge'
import { TableActions } from '@/components/shared/table-actions'

interface BackupProjectColumnsOptions {
  targetNameById: Map<number, string>
  onConfigure: (project: Project) => void
  onEdit: (project: Project) => void
  onDelete: (project: Project) => void
}

export function getBackupProjectColumns({
  targetNameById,
  onConfigure,
  onEdit,
  onDelete,
}: BackupProjectColumnsOptions): ColumnDef<Project>[] {
  return [
    {
      accessorKey: 'name',
      header: 'Project',
      cell: ({ row }) => {
        const p = row.original
        return (
          <div className="flex items-center gap-2">
            <ProjectAvatar name={p.name} logoPath={p.logoPath} size="sm" />
            <Link
              to="/backups/projects/$projectId"
              params={{ projectId: String(p.id) }}
              className="font-medium hover:underline"
            >
              {p.name}
            </Link>
            <Badge variant="outline">{p.key}</Badge>
          </div>
        )
      },
    },
    {
      accessorKey: 'tags',
      header: 'Tags',
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {row.original.tags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      accessorKey: 'url',
      header: 'Webhook URL',
      cell: ({ row }) =>
        row.original.url ? (
          <span className="font-mono text-xs">{row.original.url}</span>
        ) : (
          <span className="text-muted-foreground text-xs">Not configured</span>
        ),
    },
    {
      accessorKey: 'defaultStorageTargetId',
      header: 'Default Storage Target',
      cell: ({ row }) => {
        const id = row.original.defaultStorageTargetId
        return id ? (targetNameById.get(id) ?? `#${id}`) : '—'
      },
    },
    {
      accessorKey: 'backupSchedule',
      header: 'Backup Schedule',
      cell: ({ row }) => row.original.backupSchedule ?? '—',
    },
    {
      accessorKey: 'verificationSchedule',
      header: 'Verification Schedule',
      cell: ({ row }) => row.original.verificationSchedule ?? '—',
    },
    {
      id: 'actions',
      enableSorting: false,
      cell: ({ row }) => {
        const p = row.original
        return (
          <TableActions
            row={p}
            actions={[
              {
                key: 'configure',
                label: 'Configure',
                icon: RiSettings3Line,
                onClick: () => onConfigure(p),
              },
              {
                key: 'edit',
                label: 'Edit',
                icon: RiEditLine,
                onClick: () => onEdit(p),
              },
              {
                key: 'delete',
                label: 'Delete',
                icon: RiDeleteBinLine,
                onClick: () => onDelete(p),
                variant: 'destructive',
              },
            ]}
          />
        )
      },
    },
  ]
}

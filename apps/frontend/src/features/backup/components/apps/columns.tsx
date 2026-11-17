import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { TableActions } from '@/components/shared/table-actions'
import { Badge } from '@/components/ui/badge'
import type { App } from '@/types'
import { RiDeleteBin5Line, RiEdit2Line, RiKey2Line } from '@remixicon/react'
import { Link, useRouter } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

function RowActions({
  app,
  onEdit,
  onDelete,
}: {
  app: App
  onEdit: (app: App) => void
  onDelete: (app: App) => void
}) {
  const router = useRouter()
  return (
    <TableActions
      row={app}
      actions={[
        {
          key: 'manage-keys',
          label: 'Manage Keys',
          icon: RiKey2Line,
          onClick: (item) => {
            router.navigate({
              to: '/projects/$projectId',
              params: { projectId: String(item.id) },
              search: { tab: 'backups' },
              from: '/',
            })
          },
        },
        {
          key: 'edit',
          label: 'Edit',
          icon: RiEdit2Line,
          onClick: () => onEdit(app),
        },
        {
          key: 'delete',
          label: 'Delete',
          icon: RiDeleteBin5Line,
          onClick: () => onDelete(app),
          variant: 'danger',
        },
      ]}
    />
  )
}

export const getColumns = (
  onEdit: (app: App) => void,
  onDelete: (app: App) => void,
): ColumnDef<App>[] => [
  {
    accessorKey: 'logoPath',
    header: 'Logo',
    enableSorting: false,
    meta: {
      className: 'w-16',
    },
    cell: ({ row }) => {
      const appName = row.original.name
      const logoPath = row.original.logoPath
      const logoUrl = logoPath
        ? logoPath.startsWith('http')
          ? logoPath
          : `/${logoPath}`
        : `https://api.dicebear.com/10.x/voxel-bot/svg?backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf,d9f2d9&seed=${encodeURIComponent(appName)}`

      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-md border bg-muted/40 overflow-hidden">
          <img src={logoUrl} alt={appName} className="h-full w-full object-cover" />
        </div>
      )
    },
  },
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
    cell: ({ row }) => {
      const name = row.original.name
      return (
        <Link
          to="/projects/$projectId"
          params={{ projectId: String(row.original.id) }}
          search={{ tab: 'backups' }}
          className="font-medium hover:underline"
        >
          {name}
        </Link>
      )
    },
  },
  {
    accessorKey: 'url',
    header: ({ column }) => <DataTableColumnHeader column={column} title="URL" />,
    cell: ({ row }) => {
      const url = row.original.url
      return (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary hover:underline font-medium"
        >
          {url}
        </a>
      )
    },
  },
  {
    accessorKey: 'status',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status
      return <StatusBadge status={status === 'active' ? 'success' : 'muted'}>{status}</StatusBadge>
    },
  },
  {
    accessorKey: 'description',
    header: 'Description',
    enableSorting: false,
    cell: ({ row }) => {
      const description = row.original.description
      if (!description) return <span className="text-muted-foreground">-</span>
      return (
        <span className="line-clamp-2 max-w-[300px]" title={description}>
          {description}
        </span>
      )
    },
  },
  {
    accessorKey: 'tags',
    header: 'Tags',
    enableSorting: false,
    cell: ({ row }) => {
      const tags = row.original.tags
      if (!tags || tags.length === 0) return <span className="text-muted-foreground">-</span>
      return (
        <div className="flex gap-1">
          {tags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div>
      )
    },
  },
  {
    id: 'actions',
    header: 'Actions',
    enableSorting: false,
    meta: {
      className: 'w-1 text-right',
    },
    cell: ({ row }) => <RowActions app={row.original} onEdit={onEdit} onDelete={onDelete} />,
  },
]

import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import type { App } from '@/types'
import type { ColumnDef } from '@tanstack/react-table'
import { RiMoreFill } from '@remixicon/react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { useNavigate } from '@tanstack/react-router'

function RowActions({
  app,
  onEdit,
  onDelete,
}: {
  app: App
  onEdit: (app: App) => void
  onDelete: (app: App) => void
}) {
  const navigate = useNavigate()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" className="h-6 w-6">
          <RiMoreFill className="size-4" />
          <span className="sr-only">Open menu</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuItem
          onClick={() => navigate({ to: '/apps/$appId', params: { appId: String(app.id) } })}
        >
          Manage Keys
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onEdit(app)}>Edit</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onDelete(app)}>Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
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
    cell: ({ row }) => {
      const appName = row.original.name
      const logoPath = row.original.logoPath
      const logoUrl = logoPath
        ? logoPath.startsWith('http')
          ? logoPath
          : `/${logoPath}`
        : `https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed=${encodeURIComponent(appName)}`

      return (
        <div className="flex h-8 w-8 items-center justify-center border bg-card overflow-hidden">
          <img src={logoUrl} alt={appName} className="h-full w-full object-cover" />
        </div>
      )
    },
  },
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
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
      return <Badge variant={status === 'active' ? 'success' : 'muted'}>{status}</Badge>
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
        <div className="flex flex-wrap gap-1">
          {tags.map((tag) => (
            <Badge key={tag} variant="secondary" size="sm">
              {tag}
            </Badge>
          ))}
        </div>
      )
    },
  },
  {
    id: 'actions',
    enableSorting: false,
    cell: ({ row }) => <RowActions app={row.original} onEdit={onEdit} onDelete={onDelete} />,
  },
]

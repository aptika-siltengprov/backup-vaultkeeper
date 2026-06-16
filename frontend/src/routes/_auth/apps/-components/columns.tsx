import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import type { App } from '@/types'
import type { ColumnDef } from '@tanstack/react-table'

export const columns: ColumnDef<App>[] = [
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
]

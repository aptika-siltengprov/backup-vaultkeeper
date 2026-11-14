import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { formatRelativeTime } from '@/lib/date'
import type { UserResponse } from '@/types/platform'
import type { ColumnDef } from '@tanstack/react-table'

export const usersColumns: ColumnDef<UserResponse>[] = [
  {
    accessorKey: 'image',
    header: 'Avatar',
    enableSorting: false,
    cell: ({ row }) => {
      const name = row.original.name
      const initials = name
        ? name
            .split(' ')
            .map((n) => n[0])
            .join('')
            .slice(0, 2)
            .toUpperCase()
        : 'U'
      return (
        <Avatar className="rounded-none after:rounded-none">
          <AvatarImage
            src={`https://api.dicebear.com/10.x/critters/svg?seed=${encodeURIComponent(name)}`}
            alt={name}
            className="rounded-none"
          />
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      )
    },
  },
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
  },
  {
    accessorKey: 'email',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Email" />,
  },
  {
    accessorKey: 'username',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Username" />,
    cell: ({ row }) => {
      const username = row.original.username
      return username ? `@${username}` : '-'
    },
  },
  {
    accessorKey: 'createdAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Created At" />,
    cell: ({ row }) => {
      const createdAt = row.original.createdAt
      return <span title={createdAt}>{formatRelativeTime(createdAt)}</span>
    },
  },
]

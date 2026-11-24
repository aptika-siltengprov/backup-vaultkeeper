import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { getBaseKeyColumns } from '@/components/shared/app-key-columns'
import type { GlobalAppKey } from '@/types'
import type { ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'

export const getColumns = (onRevoke?: (key: GlobalAppKey) => void): ColumnDef<GlobalAppKey>[] => [
  {
    accessorKey: 'appName',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Project" />,
    cell: ({ row }) => {
      const appName = row.original.appName
      const appId = row.original.appId
      return (
        <Link
          to="/projects/$projectId"
          params={{ projectId: String(appId) }}
          search={{ tab: 'backups' }}
          className="font-medium hover:underline"
        >
          {appName}
        </Link>
      )
    },
  },
  ...getBaseKeyColumns<GlobalAppKey>(onRevoke),
]

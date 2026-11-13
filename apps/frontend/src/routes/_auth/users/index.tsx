import { DataTable } from '@/components/shared/data-table'
import { TableSkeleton, EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { columns } from '@/routes/_auth/users/-components/columns'
import type { UserResponse } from '@/types'
import { Await, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/users/')({
  staticData: {
    breadcrumb: 'Manage User',
    title: 'Manage User',
    description: 'View registered workspace users and roles',
  },
  loader: async () => {
    // Kick off fetch but don't await — deferred data loading pattern
    const usersPromise = fetch('/api/users').then((res) => {
      if (!res.ok) throw new Error('Failed to fetch users')
      return res.json() as Promise<UserResponse[]>
    })
    return { usersPromise }
  },
  component: UsersPage,
  errorComponent: () => <ErrorState message="Failed to load users. Please try again." />,
})

function UsersPage() {
  const { usersPromise } = Route.useLoaderData()

  usePageHeader({
    title: 'Manage User',
    description: 'View registered workspace users and roles',
  })

  return (
    <div className="space-y-6 pt-4">
      <Await promise={usersPromise} fallback={<TableSkeleton columnWidths={['w-24', 'w-32']} />}>
        {(users) =>
          users.length === 0 ? (
            <EmptyState message="No users found" />
          ) : (
            <DataTable columns={columns} data={users} searchableColumns={['name', 'username']} />
          )
        }
      </Await>
    </div>
  )
}

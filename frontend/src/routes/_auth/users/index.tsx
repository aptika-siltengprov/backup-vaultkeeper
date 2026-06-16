import { DataTable } from '@/components/shared/data-table'
import { Skeleton } from '@/components/ui/skeleton'
import { columns } from '@/routes/_auth/users/-components/columns'
import type { UserResponse } from '@/types'
import { Await, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/users/')({
  staticData: {
    breadcrumb: 'Manage User',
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
  errorComponent: UsersErrorState,
})

function UsersLoadingState() {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border">
        <div className="border-b p-4">
          <div className="flex gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <div className="flex gap-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function UsersEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-12">
      <p className="text-sm text-muted-foreground">No users found</p>
    </div>
  )
}

function UsersErrorState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-12">
      <p className="text-sm text-muted-foreground">Failed to load users. Please try again.</p>
    </div>
  )
}

function UsersPage() {
  const { usersPromise } = Route.useLoaderData()

  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-xl font-bold tracking-tight">Manage User</h1>
      <Await promise={usersPromise} fallback={<UsersLoadingState />}>
        {(users) =>
          users.length === 0 ? (
            <UsersEmptyState />
          ) : (
            <DataTable columns={columns} data={users} searchableColumns={['name', 'username']} />
          )
        }
      </Await>
    </div>
  )
}

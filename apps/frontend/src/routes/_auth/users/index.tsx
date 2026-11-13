import { ErrorState } from '@/components/shared/placeholder-states'
import { UsersView, type UserResponse } from '@/features/auth'
import { createFileRoute } from '@tanstack/react-router'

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
  return <UsersView usersPromise={usersPromise} />
}

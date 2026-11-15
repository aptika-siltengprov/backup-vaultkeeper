import { DataTable } from '@/components/shared/data-table'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { TableSkeleton, EmptyState } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import type { UserResponse } from '@/types/platform'
import { Await } from '@tanstack/react-router'
import { usersColumns } from './users-columns'

export interface UsersViewProps {
  usersPromise: Promise<UserResponse[]>
}

export function UsersView({ usersPromise }: UsersViewProps) {
  usePageHeader({
    title: 'Manage User',
    description: 'View registered workspace users and roles',
  })

  return (
    <PageWrapper>
      <Await promise={usersPromise} fallback={<TableSkeleton columnWidths={['w-24', 'w-32']} />}>
        {(users) =>
          users.length === 0 ? (
            <EmptyState message="No users found" />
          ) : (
            <DataTable
              columns={usersColumns}
              data={users}
              searchableColumns={['name', 'username']}
            />
          )
        }
      </Await>
    </PageWrapper>
  )
}

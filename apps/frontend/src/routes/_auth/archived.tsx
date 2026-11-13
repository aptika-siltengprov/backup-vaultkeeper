import { ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { ArchivedContent } from '@/features/tasks'
import { fetchProjects } from '@/features/tasks/api/projects-api'
import { fetchArchivedTasks } from '@/features/tasks/api/tasks-api'
import { usePageHeader } from '@/hooks/use-page-header'
import { Await, createFileRoute } from '@tanstack/react-router'
import * as React from 'react'

export const Route = createFileRoute('/_auth/archived')({
  staticData: {
    breadcrumb: 'Archived',
    title: 'Archived',
    description: 'Restore archived projects and tasks or permanently delete them',
  },
  loader: async () => ({
    projectsPromise: fetchProjects(true),
    archivedTasksPromise: fetchArchivedTasks(),
  }),
  component: ArchivedPageRoute,
  errorComponent: () => (
    <ErrorState
      message="Failed to load archived items. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

function ArchivedPageRoute() {
  const { projectsPromise, archivedTasksPromise } = Route.useLoaderData()
  const combinedPromise = React.useMemo(
    () => Promise.all([projectsPromise, archivedTasksPromise]),
    [projectsPromise, archivedTasksPromise],
  )

  usePageHeader({
    title: 'Archived',
    description: 'Restore archived projects and tasks or permanently delete them',
  })

  return (
    <Await promise={combinedPromise} fallback={<TableSkeleton />}>
      {([projects, archivedTasks]) => (
        <ArchivedContent projects={projects} initialArchivedTasks={archivedTasks} />
      )}
    </Await>
  )
}

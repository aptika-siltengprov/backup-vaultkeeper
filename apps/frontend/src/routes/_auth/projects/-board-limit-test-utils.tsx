import { fetchProjectHubSummaries } from '@/features/project-hub'
import { fetchProjectMilestones } from '@/features/tasks'
import { fetchProject } from '@/services/fetch-project'
import { fetchProjectTasks } from '@/services/fetch-tasks'
import type { ProjectDetails, TaskRecord } from '@/types'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'
import { Route as authLayoutRoute, RootLayout } from '../../_auth'
import { Route as projectRouteConfig } from './$projectId'

export function makeProject(overrides: Partial<ProjectDetails> = {}): ProjectDetails {
  const id = overrides.id ?? 1
  return {
    id,
    name: `Project ${id}`,
    key: id === 1 ? 'TM' : 'PX',
    emoji: '📦',
    overviewMarkdown: '',
    taskSeq: 30,
    archivedAt: null,
    createdAt: '2026-11-12T00:00:00.000Z',
    updatedAt: '2026-11-12T00:00:00.000Z',
    activeTaskCount: 24,
    archivedTaskCount: 0,
    ...overrides,
  }
}

export function makeTask(
  overrides: Partial<TaskRecord> & { id: number; taskNumber: number },
): TaskRecord {
  const projectId = overrides.projectId ?? 1
  const key = projectId === 1 ? 'TM' : 'PX'
  return {
    projectId,
    taskKey: `${key}-${overrides.taskNumber}`,
    title: `Task ${overrides.taskNumber}`,
    descriptionMarkdown: '',
    status: 'backlog',
    priority: 'none',
    type: 'feature',
    dueDate: null,
    milestoneId: null,
    link: '',
    position: 0,
    archivedAt: null,
    createdAt: '2026-11-12T00:00:00.000Z',
    updatedAt: '2026-11-12T00:00:00.000Z',
    labels: [],
    milestone: null,
    subtaskCounts: { completed: 0, total: 0 },
    commentCount: 0,
    ...overrides,
  }
}

export function makeColumnTasks(
  count: number,
  status: TaskRecord['status'],
  projectId = 1,
  startId = 1,
): TaskRecord[] {
  return Array.from({ length: count }, (_, idx) =>
    makeTask({
      id: startId + idx,
      taskNumber: startId + idx,
      projectId,
      title: `${status} task ${idx + 1}`,
      status,
      position: idx,
    }),
  )
}

export function renderBoardApp(initialRoute = '/projects/1?tab=board') {
  const rootRoute = createRootRoute({ component: Outlet })
  const authRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_auth',
    beforeLoad: authLayoutRoute.options.beforeLoad,
    component: RootLayout,
  })
  const projectRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/projects/$projectId',
    validateSearch: projectRouteConfig.options.validateSearch,
    staticData: projectRouteConfig.options.staticData,
    loader: async ({ params }: { params: { projectId: string } }) => ({
      projectPromise: fetchProject(Number(params.projectId)),
      tasksPromise: fetchProjectTasks(Number(params.projectId)),
      milestonesPromise: fetchProjectMilestones(Number(params.projectId)).catch(() => []),
      summariesPromise: fetchProjectHubSummaries().catch(() => []),
    }),
    component: projectRouteConfig.options.component,
    errorComponent: projectRouteConfig.options.errorComponent,
  })

  const routeTree = rootRoute.addChildren([authRoute.addChildren([projectRoute])])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialRoute] }),
  })
  return { router, ...render(<RouterProvider router={router} />) }
}

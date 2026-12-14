import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import type { AgentKeyMetadata, Project } from '@/features/tasks'

const fetchAgentKeysMock = vi.fn()
const fetchProjectsMock = vi.fn()

vi.mock('@/features/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/tasks')>()
  return {
    ...actual,
    fetchAgentKeys: (...args: unknown[]) => fetchAgentKeysMock(...args),
    fetchProjects: (...args: unknown[]) => fetchProjectsMock(...args),
  }
})

const { AgentKeysRoutePage } = await import('./index')

const mockKeys: AgentKeyMetadata[] = [
  {
    id: 1,
    label: 'Coding Agent',
    key_prefix: 'mw_ag_1234',
    project_ids: null,
    rate_limit_max: 3000,
    rate_limit_window_seconds: 900,
    expires_at: '2099-01-01T00:00:00.000Z',
    last_used_at: null,
    revoked_at: null,
    created_at: '2026-01-01T00:00:00.000Z',
  },
]

const mockProjects: Project[] = []

function renderAgentKeysPage() {
  const rootRoute = createRootRoute()
  const agentKeysRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/agent-keys',
    loader: () => ({
      keysPromise: fetchAgentKeysMock(),
      projectsPromise: fetchProjectsMock(),
    }),
    component: AgentKeysRoutePage,
  })
  const routeTree = rootRoute.addChildren([agentKeysRoute])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/agent-keys'] }),
  })
  return render(<RouterProvider router={router} />)
}

describe('AgentKeysPage', () => {
  beforeEach(() => {
    fetchAgentKeysMock.mockReset()
    fetchProjectsMock.mockReset()
    fetchProjectsMock.mockResolvedValue(mockProjects)
  })

  it('renders empty state when no agent keys exist', async () => {
    fetchAgentKeysMock.mockResolvedValue([])
    renderAgentKeysPage()
    expect(await screen.findByText('No agent keys created yet')).toBeInTheDocument()
  })

  it('renders agent keys with prefix, scope, and custom rate limit', async () => {
    fetchAgentKeysMock.mockResolvedValue(mockKeys)
    renderAgentKeysPage()
    expect(await screen.findByText('Coding Agent')).toBeInTheDocument()
    expect(screen.getByText('mw_ag_1234...')).toBeInTheDocument()
    expect(screen.getByText('All active projects')).toBeInTheDocument()
    expect(screen.getByText('3000 / 900s')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
  })
})

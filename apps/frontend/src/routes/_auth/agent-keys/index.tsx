import { ErrorState } from '@/components/shared/placeholder-states'
import {
  AgentKeysPage,
  fetchAgentKeys,
  fetchProjects,
  type AgentKeyMetadata,
  type Project,
} from '@/features/tasks'
import { createFileRoute, useLoaderData } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/agent-keys/')({
  loader: async () => {
    const keysPromise = fetchAgentKeys()
    const projectsPromise = fetchProjects(false)
    return { keysPromise, projectsPromise }
  },
  component: AgentKeysRoutePage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load agent keys. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function AgentKeysRoutePage() {
  const { keysPromise, projectsPromise } = useLoaderData({ strict: false }) as {
    keysPromise: Promise<AgentKeyMetadata[]>
    projectsPromise: Promise<Project[]>
  }
  return <AgentKeysPage keysPromise={keysPromise} projectsPromise={projectsPromise} />
}

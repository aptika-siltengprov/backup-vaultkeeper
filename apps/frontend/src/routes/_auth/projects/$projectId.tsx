import { ErrorState } from '@/components/shared/placeholder-states'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MarkdownEditor } from '@/routes/_auth/projects/-components/markdown-editor'
import { ProjectHeader } from '@/routes/_auth/projects/-components/project-header'
import { fetchProject } from '@/services/fetch-projects'
import { updateProject } from '@/services/update-project'
import type { ProjectDetails } from '@/types'
import { Await, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { z } from 'zod'

const projectSearchSchema = z.object({
  tab: z.enum(['board', 'table', 'overview', 'milestones']).optional(),
})

export const Route = createFileRoute('/_auth/projects/$projectId')({
  validateSearch: projectSearchSchema,
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { projectPromise?: Promise<ProjectDetails> } | undefined
      if (loaderData?.projectPromise) {
        return loaderData.projectPromise.then((p) => p.name ?? 'Project')
      }
      return 'Project'
    },
  },
  loader: async ({ params: { projectId } }) => {
    const id = Number(projectId)
    const projectPromise = fetchProject(id)
    return { projectPromise }
  },
  component: ProjectWorkspacePage,
  errorComponent: () => (
    <ErrorState message="Failed to load project. Please try again." className="rounded-md pt-4" />
  ),
})

function ProjectWorkspaceSkeleton() {
  return (
    <div className="space-y-6 pt-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-none" />
        <Skeleton className="h-7 w-48 rounded-none" />
        <Skeleton className="h-5 w-14 rounded-none" />
      </div>
      <Skeleton className="h-8 w-72 rounded-none" />
      <Skeleton className="h-64 w-full rounded-none" />
    </div>
  )
}

function ProjectWorkspaceContent({ project }: { project: ProjectDetails }) {
  const router = useRouter()
  const navigate = useNavigate({ from: Route.fullPath })
  const search = Route.useSearch()
  const activeTab = search.tab ?? 'board'
  const isArchived = project.archivedAt !== null

  const handleTabChange = (nextTab: string) => {
    if (
      nextTab === 'board' ||
      nextTab === 'table' ||
      nextTab === 'overview' ||
      nextTab === 'milestones'
    ) {
      void navigate({
        search: { tab: nextTab },
        replace: true,
      })
    }
  }

  const handleSaveOverview = async (overviewMarkdown: string) => {
    const result = await updateProject(project.id, { overviewMarkdown })
    if (!result.success) {
      toast.error(result.error)
      return false
    }
    toast.success('Overview saved')
    await router.invalidate()
    return true
  }

  return (
    <div className="space-y-6 py-4">
      <ProjectHeader project={project} />

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList>
          <TabsTrigger value="board">Board</TabsTrigger>
          <TabsTrigger value="table">Table</TabsTrigger>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="milestones">Milestones</TabsTrigger>
        </TabsList>

        <TabsContent value="board">
          <div className="border bg-card p-6 text-sm text-muted-foreground">
            Board view coming soon.
          </div>
        </TabsContent>

        <TabsContent value="table">
          <div className="border bg-card p-6 text-sm text-muted-foreground">
            Table view coming soon.
          </div>
        </TabsContent>

        <TabsContent value="overview">
          <MarkdownEditor
            value={project.overviewMarkdown}
            onSave={handleSaveOverview}
            readOnly={isArchived}
            placeholder="Document architecture notes, goals, and reference links..."
            emptyPreviewText="No overview content yet."
          />
        </TabsContent>

        <TabsContent value="milestones">
          <div className="border bg-card p-6 text-sm text-muted-foreground">
            Milestones view coming soon.
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ProjectWorkspacePage() {
  const { projectPromise } = Route.useLoaderData()

  return (
    <Await promise={projectPromise} fallback={<ProjectWorkspaceSkeleton />}>
      {(project) => <ProjectWorkspaceContent key={project.id} project={project} />}
    </Await>
  )
}

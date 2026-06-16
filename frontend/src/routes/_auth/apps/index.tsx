import { DataTable } from '@/components/shared/data-table'
import { Skeleton } from '@/components/ui/skeleton'
import { columns } from '@/routes/_auth/apps/-components/columns'
import type { App, AppResponse } from '@/types'
import { Await, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/apps/')({
  staticData: {
    breadcrumb: 'Apps',
  },
  loader: async () => {
    // Kick off fetch but don't await — deferred data loading pattern
    const appsPromise = fetch('/api/apps').then((res) => {
      if (!res.ok) throw new Error('Failed to fetch apps')
      return res.json().then((data: AppResponse[]) =>
        data.map((app) => ({
          id: app.id,
          name: app.name,
          url: app.url,
          description: app.description,
          status: app.status,
          logoPath: app.logo_path,
          tags: app.tags || [],
          createdAt: app.created_at,
          updatedAt: app.updated_at,
        })),
      ) as Promise<App[]>
    })
    return { appsPromise }
  },
  component: AppsPage,
  errorComponent: AppsErrorState,
})

function AppsLoadingState() {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-none border">
        <div className="border-b p-4">
          <div className="flex gap-4">
            <Skeleton className="h-4 w-24 rounded-none" />
            <Skeleton className="h-4 w-32 rounded-none" />
          </div>
        </div>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <div className="flex gap-4">
              <Skeleton className="h-4 w-24 rounded-none" />
              <Skeleton className="h-4 w-32 rounded-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function AppsEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed py-12">
      <p className="text-sm text-muted-foreground">No apps found</p>
    </div>
  )
}

export function AppsErrorState() {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed py-12">
      <p className="text-sm text-muted-foreground">Failed to load apps. Please try again.</p>
    </div>
  )
}

function AppsPage() {
  const { appsPromise } = Route.useLoaderData()

  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-xl font-bold tracking-tight">Apps</h1>
      <Await promise={appsPromise} fallback={<AppsLoadingState />}>
        {(apps) =>
          apps.length === 0 ? (
            <AppsEmptyState />
          ) : (
            <DataTable columns={columns} data={apps} searchableColumns={['name', 'description']} />
          )
        }
      </Await>
    </div>
  )
}

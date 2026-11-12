import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/archived')({
  staticData: {
    breadcrumb: 'Archived',
  },
  component: ArchivedPlaceholderPage,
})

function ArchivedPlaceholderPage() {
  return (
    <div className="py-6">
      <h1 className="text-xl font-semibold tracking-tight">Archived</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Archived projects and tasks view coming soon.
      </p>
    </div>
  )
}

import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/my-focus')({
  staticData: {
    breadcrumb: 'My Focus',
  },
  component: MyFocusPlaceholderPage,
})

function MyFocusPlaceholderPage() {
  return (
    <div className="py-6">
      <h1 className="text-xl font-semibold tracking-tight">My Focus</h1>
      <p className="mt-1 text-sm text-muted-foreground">Cross-project focus view coming soon.</p>
    </div>
  )
}

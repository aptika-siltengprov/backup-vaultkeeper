import { createFileRoute } from '@tanstack/react-router'
import { AllProjectsView } from '@/features/project-hub'

export const Route = createFileRoute('/_auth/projects/')({
  component: AllProjectsRouteComponent,
  staticData: {
    breadcrumb: 'Projects',
  },
})

function AllProjectsRouteComponent() {
  return <AllProjectsView />
}

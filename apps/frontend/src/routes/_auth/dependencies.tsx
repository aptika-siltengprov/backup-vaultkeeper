import { GlobalDependenciesPage } from '@/features/dependencies'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/dependencies')({
  staticData: {
    breadcrumb: 'Dependencies',
    title: 'Dependencies',
    description: 'Monitor outdated packages and vulnerabilities across all active projects',
  },
  component: GlobalDependenciesPage,
})

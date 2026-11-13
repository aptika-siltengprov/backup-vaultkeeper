import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/apps')({
  staticData: {
    breadcrumb: 'Apps',
    title: 'Apps',
    description: 'Manage client applications and backup schedules',
  },
  component: () => <Outlet />,
})

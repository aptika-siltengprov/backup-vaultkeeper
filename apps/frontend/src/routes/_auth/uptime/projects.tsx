import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/projects')({
  staticData: {
    breadcrumb: 'Projects',
  },
  component: () => <Outlet />,
})

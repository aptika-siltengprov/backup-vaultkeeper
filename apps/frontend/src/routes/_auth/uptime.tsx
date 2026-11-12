import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime')({
  staticData: {
    breadcrumb: 'Uptime',
  },
  component: () => <Outlet />,
})

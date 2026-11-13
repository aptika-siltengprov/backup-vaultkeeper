import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/monitors')({
  staticData: {
    breadcrumb: 'Monitors',
  },
  component: () => <Outlet />,
})

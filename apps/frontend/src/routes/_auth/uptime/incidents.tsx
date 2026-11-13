import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/incidents')({
  staticData: {
    breadcrumb: 'Incidents',
  },
  component: () => <Outlet />,
})

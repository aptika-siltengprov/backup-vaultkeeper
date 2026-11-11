import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/apps')({
  staticData: {
    breadcrumb: 'Apps',
  },
  component: () => <Outlet />,
})

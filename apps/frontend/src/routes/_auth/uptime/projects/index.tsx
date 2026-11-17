import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/projects/')({
  beforeLoad: () => {
    throw redirect({ to: '/projects', replace: true })
  },
})

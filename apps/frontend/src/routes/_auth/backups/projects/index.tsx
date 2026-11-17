import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/backups/projects/')({
  beforeLoad: () => {
    throw redirect({ to: '/projects', replace: true })
  },
})

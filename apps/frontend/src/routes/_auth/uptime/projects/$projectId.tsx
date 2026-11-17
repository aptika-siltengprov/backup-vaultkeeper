import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/projects/$projectId')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/projects/$projectId',
      params: { projectId: params.projectId },
      search: { tab: 'uptime' },
      replace: true,
    })
  },
})

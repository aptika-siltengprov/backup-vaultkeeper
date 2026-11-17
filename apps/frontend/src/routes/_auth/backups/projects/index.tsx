import { createFileRoute } from '@tanstack/react-router'
import { BackupProjectsPage } from '@/features/backup'

export const Route = createFileRoute('/_auth/backups/projects/')({
  component: BackupProjectsPage,
})

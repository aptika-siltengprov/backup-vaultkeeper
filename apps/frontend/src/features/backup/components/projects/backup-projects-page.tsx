import { useCallback, useEffect, useMemo, useState } from 'react'
import { RiAddLine } from '@remixicon/react'
import {
  deleteProject,
  listProjects,
  ProjectDeleteDialog,
  ProjectModal,
  type Project,
} from '@/features/projects'
import { DataTable } from '@/components/shared/data-table'
import { usePageHeader } from '@/hooks/use-page-header'
import { listStorageTargets } from '../../api'
import type { StorageTarget } from '../../types'
import { BackupConfigDialog } from '../backup-config-dialog'
import { getBackupProjectColumns } from './backup-projects-columns'

export function BackupProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [storageTargets, setStorageTargets] = useState<StorageTarget[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [configProject, setConfigProject] = useState<Project | null>(null)
  const [deletingProject, setDeletingProject] = useState<Project | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [projs, targets] = await Promise.all([listProjects(), listStorageTargets()])
      setProjects(projs)
      setStorageTargets(targets)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData()
  }, [loadData])

  usePageHeader({
    title: 'Backup Projects',
    action: {
      label: 'Create Project',
      icon: <RiAddLine />,
      onClick: () => {
        setEditingProject(null)
        setModalOpen(true)
      },
    },
  })

  const targetNameById = useMemo(() => {
    const map = new Map<number, string>()
    for (const t of storageTargets) map.set(t.id, t.name)
    return map
  }, [storageTargets])

  const columns = useMemo(
    () =>
      getBackupProjectColumns({
        targetNameById,
        onConfigure: setConfigProject,
        onEdit: (project) => {
          setEditingProject(project)
          setModalOpen(true)
        },
        onDelete: setDeletingProject,
      }),
    [targetNameById],
  )

  return (
    <div className="space-y-4">
      {loading ? (
        <div className="text-sm text-muted-foreground">Loading...</div>
      ) : (
        <DataTable columns={columns} data={projects} actionMode="sticky" />
      )}

      <ProjectModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        project={editingProject}
        onSuccess={() => void loadData()}
      />

      <BackupConfigDialog
        open={configProject !== null}
        onOpenChange={(o) => !o && setConfigProject(null)}
        project={configProject}
        storageTargets={storageTargets}
        onSuccess={() => void loadData()}
      />

      <ProjectDeleteDialog
        open={deletingProject !== null}
        onOpenChange={(o) => !o && setDeletingProject(null)}
        projectName={deletingProject?.name ?? ''}
        onConfirm={async () => {
          if (!deletingProject) return
          await deleteProject(deletingProject.id)
          setDeletingProject(null)
          void loadData()
        }}
      />
    </div>
  )
}

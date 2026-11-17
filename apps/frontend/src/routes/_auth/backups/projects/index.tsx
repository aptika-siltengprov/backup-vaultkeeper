import { useCallback, useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import {
  deleteProject,
  listProjects,
  ProjectAvatar,
  ProjectDeleteDialog,
  ProjectModal,
  type Project,
} from '@/features/projects'
import { BackupConfigDialog, listStorageTargets, type StorageTarget } from '@/features/backup'
import { DataTable } from '@/components/shared/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/_auth/backups/projects/')({
  component: BackupsProjectsPage,
})

export function BackupsProjectsPage() {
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

  const targetNameById = useMemo(() => {
    const map = new Map<number, string>()
    for (const t of storageTargets) map.set(t.id, t.name)
    return map
  }, [storageTargets])

  const columns = useMemo<ColumnDef<Project>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Project',
        cell: ({ row }) => {
          const p = row.original
          return (
            <div className="flex items-center gap-2">
              <ProjectAvatar name={p.name} logoPath={p.logoPath} size="sm" />
              <Link
                to="/backups/projects/$projectId"
                params={{ projectId: String(p.id) }}
                className="font-medium hover:underline"
              >
                {p.name}
              </Link>
              <Badge variant="outline">{p.key}</Badge>
            </div>
          )
        },
      },
      {
        accessorKey: 'tags',
        header: 'Tags',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.tags.map((tag) => (
              <Badge key={tag} variant="secondary">
                {tag}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: 'url',
        header: 'Webhook URL',
        cell: ({ row }) =>
          row.original.url ? (
            <span className="font-mono text-xs">{row.original.url}</span>
          ) : (
            <span className="text-muted-foreground text-xs">Not configured</span>
          ),
      },
      {
        accessorKey: 'defaultStorageTargetId',
        header: 'Default Storage Target',
        cell: ({ row }) => {
          const id = row.original.defaultStorageTargetId
          return id ? (targetNameById.get(id) ?? `#${id}`) : '—'
        },
      },
      {
        accessorKey: 'backupSchedule',
        header: 'Backup Schedule',
        cell: ({ row }) => row.original.backupSchedule ?? '—',
      },
      {
        accessorKey: 'verificationSchedule',
        header: 'Verification Schedule',
        cell: ({ row }) => row.original.verificationSchedule ?? '—',
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => {
          const p = row.original
          return (
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" onClick={() => setConfigProject(p)}>
                Configure
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditingProject(p)
                  setModalOpen(true)
                }}
              >
                Edit
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeletingProject(p)}>
                Delete
              </Button>
            </div>
          )
        },
      },
    ],
    [targetNameById],
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Backup Projects</h1>
        <Button
          onClick={() => {
            setEditingProject(null)
            setModalOpen(true)
          }}
        >
          Create Project
        </Button>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading...</div>
      ) : (
        <DataTable columns={columns} data={projects} />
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

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FilterPill, type FilterPillOption } from '@/components/shared/filter-pill'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { formatRelativeTime } from '@/lib/date'
import { TASK_STATUSES } from '@/lib/task-constants'
import type { Project, TaskWithProjectRecord } from '../../types'
import { RiDeleteBinLine, RiRestartLine } from '@remixicon/react'
import * as React from 'react'

interface ArchivedTasksTabProps {
  projects: Project[]
  tasks: TaskWithProjectRecord[]
  loadingTasks: boolean
  selectedProjectId: string
  busyTaskId: number | null
  onFilterChange: (projectId: string) => void
  onRestore: (task: TaskWithProjectRecord) => void
  onRequestDelete: (task: TaskWithProjectRecord) => void
}

export function ArchivedTasksTab({
  projects,
  tasks,
  loadingTasks,
  selectedProjectId,
  busyTaskId,
  onFilterChange,
  onRestore,
  onRequestDelete,
}: ArchivedTasksTabProps) {
  const projectOptions: FilterPillOption[] = React.useMemo(
    () =>
      projects.map((p) => ({
        value: String(p.id),
        label: `${p.emoji} ${p.name}`,
      })),
    [projects],
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FilterPill
            mode="single"
            title="Project"
            options={projectOptions}
            value={selectedProjectId === 'all' ? '' : selectedProjectId}
            onChange={(val) => onFilterChange(val || 'all')}
          />
        </div>
      </div>

      {loadingTasks ? (
        <TableSkeleton />
      ) : tasks.length === 0 ? (
        <EmptyState message="No archived tasks. Archived tasks appear here and return to their saved status column when restored." />
      ) : (
        <div className="divide-y rounded-xl border bg-card overflow-hidden">
          {tasks.map((task) => {
            const isBusy = busyTaskId === task.id
            return (
              <div
                key={task.id}
                data-testid={`archived-task-${task.id}`}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">
                      {task.taskKey}
                    </Badge>
                    <span className="font-medium text-foreground">{task.title}</span>
                    <Badge variant="secondary" className="text-xs">
                      {TASK_STATUSES.find((item) => item.value === task.status)?.label ??
                        task.status}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      {task.project.emoji} {task.project.name}
                    </span>
                    {task.archivedAt ? (
                      <span>• Archived {formatRelativeTime(task.archivedAt)}</span>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onRestore(task)}
                    disabled={isBusy}
                  >
                    <RiRestartLine className="size-4" />
                    Restore
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => onRequestDelete(task)}
                    disabled={isBusy}
                  >
                    <RiDeleteBinLine className="size-4" />
                    Delete permanently
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

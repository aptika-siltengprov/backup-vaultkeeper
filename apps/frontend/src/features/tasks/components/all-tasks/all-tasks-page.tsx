import { DataTable } from '@/components/shared/data-table'
import { FilterPill } from '@/components/shared/filter-pill'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { TableSkeleton } from '@/components/shared/placeholder-states'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import { Button } from '@/components/ui/button'
import { usePageHeader } from '@/hooks/use-page-header'
import {
  getTodayLocalDateString,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_TYPE_LABELS,
} from '@/lib/task-constants'
import { Await, useRouter } from '@tanstack/react-router'
import type { SortingState } from '@tanstack/react-table'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { updateTask } from '../../api/tasks-api'
import { useAllTasksFilters } from '../../hooks/use-all-tasks-filters'
import type { DueDateFilterMode } from '../../lib/all-tasks-filters'
import type { TaskPriority, TaskStatus, TaskType, TaskWithProjectRecord } from '../../types/task'
import { buildEntityFilterOptions, type FilterOption } from '../table/project-table-filters'
import { TaskDetailSheet } from '../tasks/task-detail-sheet'
import { getAllTasksColumns } from './all-tasks-columns'
import { MonthStrip } from './month-strip'

const DUE_DATE_MODE_OPTIONS: Array<{ value: DueDateFilterMode; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'selected_day', label: 'Selected day' },
  { value: 'no_due_date', label: 'No due date' },
]

function AllTasksContent({ tasks }: { tasks: TaskWithProjectRecord[] }) {
  const router = useRouter()
  const todayStr = getTodayLocalDateString()
  const filters = useAllTasksFilters(tasks, todayStr)
  const [sorting, setSorting] = useState<SortingState>([])
  const [activeSheetTask, setActiveSheetTask] = useState<{
    projectId: string
    taskKey: string
  } | null>(null)

  const projectOptions = useMemo<FilterOption[]>(() => {
    const map = new Map<number, string>()
    for (const task of tasks) {
      if (!map.has(task.project.id)) {
        map.set(task.project.id, `${task.project.emoji} ${task.project.name}`)
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, label]) => ({ value: String(id), label }))
  }, [tasks])

  const labelOptions = useMemo<FilterOption[]>(
    () =>
      buildEntityFilterOptions(tasks, (task) => task.labels, {
        value: 'unlabeled',
        label: 'Unlabeled',
      }),
    [tasks],
  )

  const statusOptions = useMemo<FilterOption<TaskStatus>[]>(
    () => TASK_STATUSES.map((s) => ({ value: s.value, label: s.label })),
    [],
  )

  const typeOptions = useMemo<FilterOption<TaskType>[]>(
    () =>
      (['feature', 'bug', 'chore'] as TaskType[]).map((t) => ({
        value: t,
        label: TASK_TYPE_LABELS[t],
      })),
    [],
  )

  const priorityOptions = useMemo<FilterOption<TaskPriority>[]>(
    () =>
      (['none', 'low', 'medium', 'high'] as TaskPriority[]).map((p) => ({
        value: p,
        label: TASK_PRIORITY_LABELS[p],
      })),
    [],
  )

  const handleInlineUpdate = useCallback(
    async (taskId: number, patch: { status?: TaskStatus; priority?: TaskPriority }) => {
      const result = await updateTask(taskId, patch)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      await router.invalidate()
    },
    [router],
  )

  const columns = useMemo(
    () =>
      getAllTasksColumns({
        statusOptions,
        priorityOptions,
        onInlineUpdate: handleInlineUpdate,
      }),
    [handleInlineUpdate, priorityOptions, statusOptions],
  )

  return (
    <div className="space-y-6">
      <MonthStrip
        month={filters.displayMonth}
        days={filters.monthDays}
        selectedDate={filters.selectedDate}
        onSelectDate={filters.selectDate}
        onClearDate={filters.clearDateSelection}
        onPrevMonth={filters.prevMonth}
        onNextMonth={filters.nextMonth}
        onToday={filters.goToTodayMonth}
      />

      <div className="space-y-3">
        <div role="region" aria-label="Task filters" className="flex flex-wrap items-center gap-2">
          <SearchFilterPill
            title="Search tasks"
            placeholder="Search by title or key..."
            value={filters.search}
            onChange={filters.setSearch}
          />
          <FilterPill
            title="Project"
            options={projectOptions}
            value={filters.projectIds}
            onChange={filters.setProjectIds}
          />
          <FilterPill
            title="Status"
            options={statusOptions}
            value={filters.statuses}
            onChange={filters.setStatuses}
          />
          <FilterPill
            title="Priority"
            options={priorityOptions}
            value={filters.priorities}
            onChange={filters.setPriorities}
          />
          <FilterPill
            title="Type"
            options={typeOptions}
            value={filters.types}
            onChange={filters.setTypes}
          />
          <FilterPill
            title="Label"
            options={labelOptions}
            value={filters.labelIds}
            onChange={filters.setLabelIds}
          />
          <FilterPill
            mode="single"
            title="Due date"
            options={DUE_DATE_MODE_OPTIONS}
            value={filters.dueDateMode}
            onChange={filters.changeDueDateMode}
          />
          {filters.hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={filters.clearFilters}>
              Clear filters
            </Button>
          )}
        </div>

        <DataTable
          columns={columns}
          data={filters.tableTasks}
          sorting={sorting}
          onSortingChange={setSorting}
          onRowClick={(task) =>
            setActiveSheetTask({ projectId: String(task.projectId), taskKey: task.taskKey })
          }
          emptyMessage={
            tasks.length === 0 ? 'No active tasks found.' : 'No tasks match the active filters.'
          }
        />
      </div>

      <TaskDetailSheet
        projectId={activeSheetTask?.projectId ?? ''}
        taskKey={activeSheetTask?.taskKey}
        onClose={() => setActiveSheetTask(null)}
        onTaskUpdated={() => void router.invalidate()}
        onTaskDeleted={() => void router.invalidate()}
      />
    </div>
  )
}

export function AllTasksPage({ tasksPromise }: { tasksPromise: Promise<TaskWithProjectRecord[]> }) {
  usePageHeader({
    title: 'All Tasks',
    description: 'All unarchived tasks across active projects',
  })

  return (
    <PageWrapper>
      <Await
        promise={tasksPromise}
        fallback={<TableSkeleton columnWidths={['w-20', 'w-48', 'w-28', 'w-24', 'w-24']} />}
      >
        {(tasks) => <AllTasksContent tasks={tasks} />}
      </Await>
    </PageWrapper>
  )
}

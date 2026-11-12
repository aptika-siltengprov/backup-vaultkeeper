import { ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import {
  formatTaskDueDate,
  TASK_LABEL_COLOR_CLASSES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
} from '@/lib/task-constants'
import { cn } from '@/lib/utils'
import { fetchMyFocus } from '@/services/fetch-my-focus'
import { updateTask } from '@/services/update-task'
import type { MyFocusResponse, TaskPriority, TaskStatus, TaskWithProjectRecord } from '@/types'
import {
  RiArrowDownLine,
  RiArrowUpDoubleLine,
  RiCalendarLine,
  RiEqualLine,
  RiFocus3Line,
  RiSubtractLine,
} from '@remixicon/react'
import { Await, createFileRoute, Link, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'

export const Route = createFileRoute('/_auth/my-focus')({
  staticData: {
    breadcrumb: 'My Focus',
  },
  loader: async () => ({
    myFocusPromise: fetchMyFocus(),
  }),
  component: MyFocusPage,
  errorComponent: () => (
    <ErrorState message="Failed to load My Focus. Please try again." className="rounded-md pt-4" />
  ),
})

function TaskPriorityIndicator({ priority }: { priority: TaskPriority }) {
  const label = `Priority: ${TASK_PRIORITY_LABELS[priority]}`
  switch (priority) {
    case 'high':
      return (
        <span
          className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400"
          aria-label={label}
          title={label}
        >
          <RiArrowUpDoubleLine className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{TASK_PRIORITY_LABELS[priority]}</span>
        </span>
      )
    case 'medium':
      return (
        <span
          className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400"
          aria-label={label}
          title={label}
        >
          <RiEqualLine className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{TASK_PRIORITY_LABELS[priority]}</span>
        </span>
      )
    case 'low':
      return (
        <span
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400"
          aria-label={label}
          title={label}
        >
          <RiArrowDownLine className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{TASK_PRIORITY_LABELS[priority]}</span>
        </span>
      )
    case 'none':
      return (
        <span
          className="inline-flex items-center gap-1 text-xs text-muted-foreground/70"
          aria-label={label}
          title={label}
        >
          <RiSubtractLine className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{TASK_PRIORITY_LABELS[priority]}</span>
        </span>
      )
  }
}

function MyFocusTaskRow({
  task,
  isOverdue,
  busy,
  onStatusChange,
}: {
  task: TaskWithProjectRecord
  isOverdue: boolean
  busy: boolean
  onStatusChange: (task: TaskWithProjectRecord, status: TaskStatus) => void
}) {
  return (
    <div
      data-testid={`my-focus-task-${task.taskKey}`}
      className="flex flex-col gap-2 border-b px-3 py-2.5 last:border-b-0 hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/projects/$projectId"
            params={{ projectId: String(task.projectId) }}
            search={{ task: task.taskKey }}
            className="group inline-flex min-w-0 items-center gap-2 text-sm font-medium hover:underline"
          >
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{task.taskKey}</span>
            <span className="truncate">{task.title}</span>
          </Link>

          <Link
            to="/projects/$projectId"
            params={{ projectId: String(task.projectId) }}
            search={{ task: task.taskKey }}
            className="inline-flex shrink-0 items-center gap-1 rounded-none border bg-muted/40 px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <span aria-hidden="true">{task.project.emoji}</span>
            <span>{task.project.name}</span>
          </Link>
        </div>

        {task.labels.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {task.labels.map((label) => (
              <span
                key={label.id}
                className={cn(
                  'inline-flex items-center border px-1.5 py-0.5 text-[11px] font-medium leading-none',
                  TASK_LABEL_COLOR_CLASSES[label.color],
                )}
              >
                {label.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
        <TaskPriorityIndicator priority={task.priority} />

        {task.dueDate && (
          <span
            data-testid={`due-date-${task.taskKey}`}
            className={cn(
              'inline-flex items-center gap-1 text-xs',
              isOverdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground',
            )}
          >
            <RiCalendarLine className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{formatTaskDueDate(task.dueDate)}</span>
          </span>
        )}

        <select
          aria-label={`Status for ${task.taskKey}`}
          value={task.status}
          disabled={busy}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onStatusChange(task, e.target.value as TaskStatus)}
          className="h-7 rounded-none border bg-background px-2 text-xs hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
        >
          {TASK_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

function MyFocusSection({
  title,
  testId,
  tasks,
  today,
  isOverdueSection = false,
  emptyMessage,
  busyTaskId,
  onStatusChange,
}: {
  title: string
  testId: string
  tasks: TaskWithProjectRecord[]
  today: string
  isOverdueSection?: boolean
  emptyMessage: string
  busyTaskId: number | null
  onStatusChange: (task: TaskWithProjectRecord, status: TaskStatus) => void
}) {
  return (
    <section data-testid={testId} className="space-y-2">
      <div className="flex items-center gap-2">
        <h2
          className={cn(
            'text-sm font-semibold tracking-tight',
            isOverdueSection && tasks.length > 0 && 'text-red-600 dark:text-red-400',
          )}
        >
          {title}
        </h2>
        <Badge variant="secondary" className="h-5 rounded-none px-1.5 font-mono text-[11px]">
          {tasks.length}
        </Badge>
      </div>

      {tasks.length === 0 ? (
        <div className="border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          {emptyMessage}
        </div>
      ) : (
        <div className="border bg-card">
          {tasks.map((task) => (
            <MyFocusTaskRow
              key={task.id}
              task={task}
              isOverdue={isOverdueSection || (task.dueDate !== null && task.dueDate < today)}
              busy={busyTaskId === task.id}
              onStatusChange={onStatusChange}
            />
          ))}
        </div>
      )}
    </section>
  )
}

function MyFocusContent({ data }: { data: MyFocusResponse }) {
  const router = useRouter()
  const [busyTaskId, setBusyTaskId] = React.useState<number | null>(null)

  const handleStatusChange = async (task: TaskWithProjectRecord, nextStatus: TaskStatus) => {
    if (nextStatus === task.status) return
    setBusyTaskId(task.id)
    const result = await updateTask(task.id, { status: nextStatus })
    if (result.success) {
      await router.invalidate()
      setBusyTaskId(null)
    } else {
      setBusyTaskId(null)
      toast.error(result.error || 'Failed to update task status')
    }
  }

  return (
    <div className="space-y-6 py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <RiFocus3Line className="size-5 text-muted-foreground" aria-hidden="true" />
            <h1 className="text-xl font-semibold tracking-tight">My Focus</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Actionable tasks across active projects for {data.today}.
          </p>
        </div>
      </div>

      <div className="space-y-6">
        <MyFocusSection
          title="Overdue"
          testId="my-focus-section-overdue"
          tasks={data.overdue}
          today={data.today}
          isOverdueSection
          emptyMessage="No overdue tasks."
          busyTaskId={busyTaskId}
          onStatusChange={handleStatusChange}
        />

        <MyFocusSection
          title="In progress"
          testId="my-focus-section-in-progress"
          tasks={data.inProgress}
          today={data.today}
          emptyMessage="No tasks in progress."
          busyTaskId={busyTaskId}
          onStatusChange={handleStatusChange}
        />

        <MyFocusSection
          title="Due in the next 7 days"
          testId="my-focus-section-due-next-7-days"
          tasks={data.dueNext7Days}
          today={data.today}
          emptyMessage="No tasks due in the next 7 days."
          busyTaskId={busyTaskId}
          onStatusChange={handleStatusChange}
        />
      </div>
    </div>
  )
}

function MyFocusPage() {
  const { myFocusPromise } = Route.useLoaderData()

  return (
    <React.Suspense fallback={<TableSkeleton />}>
      <Await promise={myFocusPromise}>{(data) => <MyFocusContent data={data} />}</Await>
    </React.Suspense>
  )
}

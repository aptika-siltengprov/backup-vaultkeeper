import { ErrorState } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { fetchCalendar, fetchProjects, updateTask } from '../../api'
import {
  addDays,
  addMonths,
  formatCalendarDate,
  getVisibleRange,
  type CalendarViewMode,
} from '../../lib/calendar-grid'
import type { CalendarResponse, Project, TaskWithProjectRecord } from '../../types'
import { TaskDetailSheet } from '../tasks/task-detail-sheet'
import { CalendarDayCell } from './calendar-day-cell'
import { CalendarQuickCreateDialog } from './calendar-quick-create-dialog'
import { CalendarToolbar } from './calendar-toolbar'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

interface CalendarPageProps {
  initialCalendarPromise: Promise<CalendarResponse>
  initialAnchorDate?: Date
}

export function CalendarPage({ initialCalendarPromise, initialAnchorDate }: CalendarPageProps) {
  usePageHeader({
    title: 'Calendar',
    description: 'Cross-project schedule of Task due dates and Milestone target dates',
  })

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month')
  const [anchorDate, setAnchorDate] = useState<Date>(() => initialAnchorDate ?? new Date())
  const [projectId, setProjectId] = useState<number | undefined>(undefined)
  const [includeDone, setIncludeDone] = useState(false)

  const [data, setData] = useState<CalendarResponse>({ tasks: [], milestones: [] })
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const initialLoadedRef = useRef(false)

  const [selectedTask, setSelectedTask] = useState<TaskWithProjectRecord | null>(null)
  const [quickCreateDate, setQuickCreateDate] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
  )

  const range = useMemo(() => getVisibleRange(viewMode, anchorDate), [viewMode, anchorDate])
  const todayStr = useMemo(() => formatCalendarDate(new Date()), [])

  useEffect(() => {
    let cancelled = false
    fetchProjects()
      .then((list) => {
        if (!cancelled) setProjects(list)
      })
      .catch(() => {
        // Non-blocking: project filter will just show All projects
      })
    return () => {
      cancelled = true
    }
  }, [])

  const loadCalendar = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchCalendar({
        from: range.from,
        to: range.to,
        projectId,
        includeDone,
      })
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calendar')
    } finally {
      setLoading(false)
    }
  }, [range.from, range.to, projectId, includeDone])

  useEffect(() => {
    let cancelled = false
    if (!initialLoadedRef.current) {
      initialLoadedRef.current = true
      initialCalendarPromise
        .then((res) => {
          if (!cancelled) {
            setData(res)
            setLoading(false)
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Failed to load calendar')
            setLoading(false)
          }
        })
      return () => {
        cancelled = true
      }
    }

    void loadCalendar()
  }, [initialCalendarPromise, loadCalendar])

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskWithProjectRecord[]>()
    for (const task of data.tasks) {
      if (!task.dueDate) continue
      const list = map.get(task.dueDate) ?? []
      list.push(task)
      map.set(task.dueDate, list)
    }
    return map
  }, [data.tasks])

  const milestonesByDate = useMemo(() => {
    const map = new Map<string, CalendarResponse['milestones']>()
    for (const milestone of data.milestones) {
      if (!milestone.targetDate) continue
      const list = map.get(milestone.targetDate) ?? []
      list.push(milestone)
      map.set(milestone.targetDate, list)
    }
    return map
  }, [data.milestones])

  function handlePrev() {
    setAnchorDate((prev) => (viewMode === 'month' ? addMonths(prev, -1) : addDays(prev, -7)))
  }

  function handleNext() {
    setAnchorDate((prev) => (viewMode === 'month' ? addMonths(prev, 1) : addDays(prev, 7)))
  }

  function handleToday() {
    setAnchorDate(new Date())
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over) return

    const task = active.data.current?.task as TaskWithProjectRecord | undefined
    const targetDate = over.data.current?.date as string | undefined
    if (!task || !targetDate || task.dueDate === targetDate) return

    const previousTasks = data.tasks
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, dueDate: targetDate } : t)),
    }))

    try {
      await updateTask(task.id, { dueDate: targetDate })
    } catch {
      setData((prev) => ({ ...prev, tasks: previousTasks }))
      toast.error('Failed to reschedule task')
    }
  }

  return (
    <div className="space-y-4">
      <CalendarToolbar
        label={range.label}
        viewMode={viewMode}
        projectId={projectId}
        includeDone={includeDone}
        projects={projects}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        onViewModeChange={setViewMode}
        onProjectChange={setProjectId}
        onIncludeDoneChange={setIncludeDone}
      />

      {error ? (
        <ErrorState message={error} className="rounded-md pt-4" />
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="overflow-hidden rounded-lg border bg-background">
            <div className="grid grid-cols-7 border-b bg-muted/40">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="border-r px-2 py-1.5 text-center text-xs font-medium text-muted-foreground last:border-r-0"
                >
                  {day}
                </div>
              ))}
            </div>

            {loading && data.tasks.length === 0 && data.milestones.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
                Loading calendar...
              </div>
            ) : (
              <div className="grid grid-cols-7">
                {range.days.map((day) => (
                  <CalendarDayCell
                    key={day.date}
                    day={day}
                    isToday={day.date === todayStr}
                    viewMode={viewMode}
                    tasks={tasksByDate.get(day.date) ?? []}
                    milestones={milestonesByDate.get(day.date) ?? []}
                    onSelectTask={setSelectedTask}
                    onQuickCreate={setQuickCreateDate}
                  />
                ))}
              </div>
            )}
          </div>
        </DndContext>
      )}

      <TaskDetailSheet
        projectId={selectedTask ? String(selectedTask.projectId) : ''}
        taskKey={selectedTask?.taskKey}
        onClose={() => setSelectedTask(null)}
        onTaskUpdated={() => void loadCalendar()}
        onTaskDeleted={() => {
          setSelectedTask(null)
          void loadCalendar()
        }}
      />

      <CalendarQuickCreateDialog
        key={quickCreateDate ?? 'closed'}
        open={quickCreateDate !== null}
        dueDate={quickCreateDate}
        defaultProjectId={projectId}
        projects={projects}
        onOpenChange={(open) => {
          if (!open) setQuickCreateDate(null)
        }}
        onCreated={() => void loadCalendar()}
      />
    </div>
  )
}

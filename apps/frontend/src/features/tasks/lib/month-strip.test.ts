import { describe, expect, it } from 'vitest'
import type { TaskWithProjectRecord } from '../types/task'
import { applyDueDateFilter, filterTasksByNonDateFilters } from './all-tasks-filters'
import { formatMonthYearLabel, getMonthStripDays } from './month-strip'

function makeTask(overrides: Partial<TaskWithProjectRecord> = {}): TaskWithProjectRecord {
  return {
    id: 1,
    projectId: 10,
    taskNumber: 1,
    taskKey: 'ALP-1',
    title: 'Sample task',
    descriptionMarkdown: '',
    status: 'todo',
    priority: 'medium',
    type: 'feature',
    dueDate: null,
    milestoneId: null,
    link: '',
    position: 0,
    archivedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    labels: [],
    milestone: null,
    subtaskCounts: { completed: 0, total: 0 },
    commentCount: 0,
    project: {
      id: 10,
      name: 'Alpha',
      key: 'ALP',
      emoji: '🚀',
      archivedAt: null,
    },
    ...overrides,
  }
}

describe('month-strip', () => {
  it('generates exact days for 28, 29, 30, and 31-day months', () => {
    expect(getMonthStripDays({ year: 2025, monthIndex: 1 }, '2025-02-10', [])).toHaveLength(28)
    expect(getMonthStripDays({ year: 2024, monthIndex: 1 }, '2024-02-10', [])).toHaveLength(29)
    expect(getMonthStripDays({ year: 2026, monthIndex: 10 }, '2026-11-10', [])).toHaveLength(30)
    expect(getMonthStripDays({ year: 2026, monthIndex: 11 }, '2026-12-10', [])).toHaveLength(31)
  })

  it('computes weekday initials, today, weekend, due counts, and overdue flags', () => {
    const tasks = [
      makeTask({ id: 1, dueDate: '2026-12-10', status: 'todo' }),
      makeTask({ id: 2, dueDate: '2026-12-10', status: 'done' }),
      makeTask({ id: 3, dueDate: '2026-12-11', status: 'done' }),
      makeTask({ id: 4, dueDate: '2026-12-14', status: 'in_progress' }),
      makeTask({ id: 5, dueDate: '2026-12-20', status: 'todo' }),
      makeTask({ id: 6, dueDate: null, status: 'todo' }),
    ]

    const days = getMonthStripDays({ year: 2026, monthIndex: 11 }, '2026-12-14', tasks)

    expect(days[0]).toEqual({
      date: '2026-12-01',
      dayOfMonth: 1,
      weekdayInitial: 'T',
      isToday: false,
      isWeekend: false,
      dueCount: 0,
      hasOverdue: false,
    })

    expect(days[9]).toMatchObject({
      date: '2026-12-10',
      dayOfMonth: 10,
      weekdayInitial: 'T',
      isToday: false,
      isWeekend: false,
      dueCount: 2,
      hasOverdue: true,
    })

    expect(days[10]).toMatchObject({
      date: '2026-12-11',
      dueCount: 1,
      hasOverdue: false,
    })

    expect(days[11]).toMatchObject({
      date: '2026-12-12',
      weekdayInitial: 'S',
      isWeekend: true,
      dueCount: 0,
    })

    expect(days[13]).toMatchObject({
      date: '2026-12-14',
      weekdayInitial: 'M',
      isToday: true,
      isWeekend: false,
      dueCount: 1,
      hasOverdue: false,
    })
  })

  it('formats Month/Year label', () => {
    expect(formatMonthYearLabel({ year: 2026, monthIndex: 11 })).toBe('December 2026')
    expect(formatMonthYearLabel({ year: 2024, monthIndex: 1 })).toBe('February 2024')
  })

  it('filters tasks by non-date filters and due date mode', () => {
    const t1 = makeTask({
      id: 1,
      taskKey: 'ALP-1',
      title: 'Fix login bug',
      projectId: 10,
      status: 'in_progress',
      priority: 'high',
      type: 'bug',
      dueDate: '2026-12-14',
      labels: [{ id: 100, name: 'Auth', color: 'red' }],
    })
    const t2 = makeTask({
      id: 2,
      taskKey: 'BET-2',
      title: 'Write docs',
      projectId: 20,
      project: { id: 20, name: 'Beta', key: 'BET', emoji: '🧪', archivedAt: null },
      status: 'done',
      priority: 'low',
      type: 'chore',
      dueDate: null,
      labels: [],
    })

    const bySearch = filterTasksByNonDateFilters([t1, t2], {
      search: 'alp-1',
      projectIds: [],
      statuses: [],
      types: [],
      priorities: [],
      labelIds: [],
    })
    expect(bySearch.map((t) => t.id)).toEqual([1])

    const byUnlabeled = filterTasksByNonDateFilters([t1, t2], {
      search: '',
      projectIds: [],
      statuses: [],
      types: [],
      priorities: [],
      labelIds: ['unlabeled'],
    })
    expect(byUnlabeled.map((t) => t.id)).toEqual([2])

    expect(applyDueDateFilter([t1, t2], 'all', null).map((t) => t.id)).toEqual([1, 2])
    expect(applyDueDateFilter([t1, t2], 'selected_day', '2026-12-14').map((t) => t.id)).toEqual([1])
    expect(applyDueDateFilter([t1, t2], 'no_due_date', null).map((t) => t.id)).toEqual([2])
  })
})

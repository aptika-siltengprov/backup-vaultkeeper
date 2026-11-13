import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../../db.js'
import { clearTaskManagerTables } from '../../test-utils/task-manager-helpers.js'
import {
  projectsRouter,
  milestonesRouter,
  taskLabelsRouter,
  tasksRouter,
  subtasksRouter,
  myFocusRouter,
  seedTasksDomain,
  formatTaskKey,
  mapSubtaskRow,
  buildSubtaskCounts,
  hydrateTaskRecord,
  hydrateTaskWithProjectRecord,
  partitionMyFocusTasks,
  addDaysUtc,
  type TaskRow,
  type TaskWithProjectRow,
} from './index.js'

describe('Tasks Domain Module', () => {
  describe('Facade Exports', () => {
    it('exports all vertical domain routers and seed function', () => {
      expect(projectsRouter).toBeDefined()
      expect(milestonesRouter).toBeDefined()
      expect(taskLabelsRouter).toBeDefined()
      expect(tasksRouter).toBeDefined()
      expect(subtasksRouter).toBeDefined()
      expect(myFocusRouter).toBeDefined()
      expect(typeof seedTasksDomain).toBe('function')
    })

    it('exports core domain helpers', () => {
      expect(formatTaskKey('PROJ', 42)).toBe('PROJ-42')
      expect(buildSubtaskCounts({ total: '3', completed: 2 })).toEqual({ total: 3, completed: 2 })
      expect(
        mapSubtaskRow({
          id: 1,
          task_id: 10,
          title: 'Subtask 1',
          is_done: 1,
          position: 0,
          created_at: '2026-11-12T00:00:00.000Z',
          updated_at: '2026-11-12T00:00:00.000Z',
        }),
      ).toEqual({
        id: 1,
        taskId: 10,
        title: 'Subtask 1',
        isDone: true,
        position: 0,
        createdAt: '2026-11-12T00:00:00.000Z',
        updatedAt: '2026-11-12T00:00:00.000Z',
      })
    })
  })

  describe('my-focus.domain', () => {
    it('calculates UTC date additions correctly with month and year rollovers', () => {
      expect(addDaysUtc('2026-11-12', 7)).toBe('2026-11-19')
      expect(addDaysUtc('2026-11-28', 5)).toBe('2026-12-03')
      expect(addDaysUtc('2026-12-30', 5)).toBe('2027-01-04')
    })

    it('partitions tasks into overdue, in-progress, and due-next-7-days', () => {
      const today = '2026-11-12'
      const now = new Date().toISOString()

      const baseRow: TaskWithProjectRow = {
        id: 1,
        project_id: 1,
        task_number: 1,
        title: 'Task 1',
        description_markdown: '',
        status: 'todo',
        priority: 'medium',
        type: 'feature',
        due_date: null,
        milestone_id: null,
        link: '',
        position: 0,
        archived_at: null,
        created_at: now,
        updated_at: now,
        p_id: 1,
        p_name: 'Alpha Project',
        p_key: 'ALPHA',
        p_emoji: '📦',
        p_archived_at: null,
      }

      const overdueRow: TaskWithProjectRow = {
        ...baseRow,
        id: 101,
        task_number: 1,
        due_date: '2026-11-10',
        status: 'in_progress',
      }

      const inProgressRow: TaskWithProjectRow = {
        ...baseRow,
        id: 102,
        task_number: 2,
        status: 'in_progress',
        due_date: '2026-11-15',
      }

      const testingRow: TaskWithProjectRow = {
        ...baseRow,
        id: 103,
        task_number: 3,
        status: 'testing',
        due_date: null,
      }

      const dueSoonRow: TaskWithProjectRow = {
        ...baseRow,
        id: 104,
        task_number: 4,
        status: 'todo',
        due_date: '2026-11-18',
      }

      const futureRow: TaskWithProjectRow = {
        ...baseRow,
        id: 105,
        task_number: 5,
        status: 'backlog',
        due_date: '2026-11-25',
      }

      const result = partitionMyFocusTasks(today, [
        overdueRow,
        inProgressRow,
        testingRow,
        dueSoonRow,
        futureRow,
      ])

      expect(result.today).toBe(today)
      expect(result.overdue.map((t) => t.id)).toEqual([101])
      expect(result.inProgress.map((t) => t.id)).toEqual([102, 103])
      expect(result.dueNext7Days.map((t) => t.id)).toEqual([104])
    })
  })

  describe('Hydration Functions', () => {
    let projectId: number
    let milestoneId: number
    let labelId: number

    beforeEach(() => {
      clearTaskManagerTables()
      db.prepare('DELETE FROM task_labels').run()

      const now = new Date().toISOString()
      const p = db
        .prepare(
          `
        INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
        VALUES ('Test Project', 'TST', '🚀', '# Notes', 1, NULL, ?, ?)
      `,
        )
        .run(now, now)
      projectId = Number(p.lastInsertRowid)

      const m = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, state, target_date, created_at, updated_at)
        VALUES (?, 'v1.0 Milestone', 'open', '2026-12-31', ?, ?)
      `,
        )
        .run(projectId, now, now)
      milestoneId = Number(m.lastInsertRowid)

      const l = db
        .prepare(
          `
        INSERT INTO task_labels (name, color, created_at)
        VALUES ('frontend', 'blue', ?)
      `,
        )
        .run(now)
      labelId = Number(l.lastInsertRowid)
    })

    it('hydrates a TaskRow with labels, milestone summary, and subtask counts', () => {
      const now = new Date().toISOString()
      const taskRes = db
        .prepare(
          `
        INSERT INTO tasks (
          project_id, task_number, title, description_markdown,
          status, priority, type, due_date, milestone_id, link, position,
          archived_at, created_at, updated_at
        ) VALUES (?, 1, 'Hydrate Task', 'Detailed description', 'todo', 'high', 'feature', '2026-11-20', ?, '', 0, NULL, ?, ?)
      `,
        )
        .run(projectId, milestoneId, now, now)
      const taskId = Number(taskRes.lastInsertRowid)

      db.prepare('INSERT INTO task_label_assignments (task_id, label_id) VALUES (?, ?)').run(
        taskId,
        labelId,
      )

      db.prepare(
        `INSERT INTO subtasks (task_id, title, is_done, position, created_at, updated_at)
         VALUES (?, 'Subtask 1', 1, 0, ?, ?), (?, 'Subtask 2', 0, 1, ?, ?)`,
      ).run(taskId, now, now, taskId, now, now)

      const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as TaskRow
      const hydrated = hydrateTaskRecord(row, 'TST')

      expect(hydrated.id).toBe(taskId)
      expect(hydrated.taskKey).toBe('TST-1')
      expect(hydrated.title).toBe('Hydrate Task')
      expect(hydrated.labels).toEqual([{ id: labelId, name: 'frontend', color: 'blue' }])
      expect(hydrated.milestone).toEqual({
        id: milestoneId,
        name: 'v1.0 Milestone',
        state: 'open',
        targetDate: '2026-12-31',
      })
      expect(hydrated.subtaskCounts).toEqual({
        total: 2,
        completed: 1,
      })
    })

    it('hydrates a TaskWithProjectRow with embedded project metadata', () => {
      const now = new Date().toISOString()
      const taskRes = db
        .prepare(
          `
        INSERT INTO tasks (
          project_id, task_number, title, description_markdown,
          status, priority, type, due_date, milestone_id, link, position,
          archived_at, created_at, updated_at
        ) VALUES (?, 2, 'With Project Task', '', 'todo', 'low', 'chore', NULL, NULL, '', 1, NULL, ?, ?)
      `,
        )
        .run(projectId, now, now)
      const taskId = Number(taskRes.lastInsertRowid)

      const row = db
        .prepare(
          `
        SELECT
          t.*,
          p.id AS p_id,
          p.name AS p_name,
          p.key AS p_key,
          p.emoji AS p_emoji,
          p.archived_at AS p_archived_at
        FROM tasks t
        INNER JOIN projects p ON p.id = t.project_id
        WHERE t.id = ?
      `,
        )
        .get(taskId) as TaskWithProjectRow

      const hydrated = hydrateTaskWithProjectRecord(row)

      expect(hydrated.id).toBe(taskId)
      expect(hydrated.taskKey).toBe('TST-2')
      expect(hydrated.project).toEqual({
        id: projectId,
        name: 'Test Project',
        key: 'TST',
        emoji: '🚀',
        archivedAt: null,
      })
      expect(hydrated.labels).toEqual([])
      expect(hydrated.milestone).toBeNull()
      expect(hydrated.subtaskCounts).toEqual({ total: 0, completed: 0 })
    })
  })
})

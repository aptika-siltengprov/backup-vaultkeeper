import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { addDaysUtc, subHours } from '../../../seed/types.js'
import {
  PROJECTS_FIXTURES,
  MILESTONES_FIXTURES,
  TASK_LABELS_DATA,
} from './tasks-project-fixtures.js'
import { INFRA_SEC_TASKS_FIXTURES } from './tasks-data-fixtures.js'
import { DEV_TASKS_FIXTURES } from './tasks-dev-fixtures.js'

const ALL_TASKS_FIXTURES = [...INFRA_SEC_TASKS_FIXTURES, ...DEV_TASKS_FIXTURES]
export function seedTasksDomain(
  now: Date = new Date(),
  nowIso: string = now.toISOString(),
  todayCal: string = nowIso.slice(0, 10),
): void {
  logger.info('Seeding project management (projects, milestones, tasks)...')

  const insertProject = db.prepare(`
    INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const projectIds: number[] = []
  for (const p of PROJECTS_FIXTURES) {
    const archivedAt = p.archivedHoursAgo ? subHours(now, p.archivedHoursAgo).toISOString() : null
    const createdAt = subHours(now, p.createdHoursAgo).toISOString()
    const updatedAt = archivedAt ?? nowIso

    const id = Number(
      insertProject.run(
        p.name,
        p.key,
        p.emoji,
        p.overviewMarkdown,
        p.taskSeq,
        archivedAt,
        createdAt,
        updatedAt,
      ).lastInsertRowid,
    )
    projectIds.push(id)
  }

  // Milestones
  const insertMilestone = db.prepare(`
    INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  const milestoneIds: number[] = []
  for (const m of MILESTONES_FIXTURES) {
    const id = Number(
      insertMilestone.run(
        projectIds[m.projectIndex],
        m.name,
        addDaysUtc(todayCal, m.targetDaysDelta),
        m.state,
        subHours(now, m.createdHoursAgo).toISOString(),
        m.updatedHoursAgo ? subHours(now, m.updatedHoursAgo).toISOString() : nowIso,
      ).lastInsertRowid,
    )
    milestoneIds.push(id)
  }

  // Task Labels
  const insertTaskLabel = db.prepare(`
    INSERT INTO task_labels (name, color, created_at) VALUES (?, ?, ?)
  `)
  const labelIdMap: Record<string, number> = {}
  for (const l of TASK_LABELS_DATA) {
    labelIdMap[l.name] = Number(insertTaskLabel.run(l.name, l.color, nowIso).lastInsertRowid)
  }

  // Tasks & Subtasks
  const insertTask = db.prepare(`
    INSERT INTO tasks (
      project_id, task_number, title, description_markdown,
      status, priority, type, due_date, milestone_id, link, position,
      archived_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertSubtask = db.prepare(`
    INSERT INTO subtasks (task_id, title, is_done, position, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  const insertTaskLabelAssign = db.prepare(`
    INSERT INTO task_label_assignments (task_id, label_id) VALUES (?, ?)
  `)

  for (let i = 0; i < ALL_TASKS_FIXTURES.length; i++) {
    const t = ALL_TASKS_FIXTURES[i]
    const dueDate = t.dueDaysDelta !== null ? addDaysUtc(todayCal, t.dueDaysDelta) : null
    const milestoneId = t.milestoneIndex !== null ? milestoneIds[t.milestoneIndex] : null

    const taskId = Number(
      insertTask.run(
        projectIds[t.projectIndex],
        t.taskNum,
        t.title,
        t.desc,
        t.status,
        t.priority,
        t.type,
        dueDate,
        milestoneId,
        '',
        i,
        null,
        subHours(now, 24 * 10).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )

    for (const labelName of t.labels) {
      if (labelIdMap[labelName]) {
        insertTaskLabelAssign.run(taskId, labelIdMap[labelName])
      }
    }

    if (t.subtasks) {
      for (let sIdx = 0; sIdx < t.subtasks.length; sIdx++) {
        const st = t.subtasks[sIdx]
        insertSubtask.run(
          taskId,
          st.title,
          st.done ? 1 : 0,
          sIdx,
          subHours(now, 24 * 5).toISOString(),
          nowIso,
        )
      }
    }
  }
}

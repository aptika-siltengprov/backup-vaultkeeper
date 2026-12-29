// Public Facade for Tasks Domain Module

// Projects
export * from './projects/projects.schemas.js'
export * from './projects/projects.store.js'
export { projectsRouter } from './projects/projects.routes.js'

// Milestones
export * from './milestones/milestones.schemas.js'
export * from './milestones/milestones.store.js'
export { milestonesRouter } from './milestones/milestones.routes.js'

// Task Labels
export * from './task-labels/task-labels.schemas.js'
export * from './task-labels/task-labels.store.js'
export { taskLabelsRouter } from './task-labels/task-labels.routes.js'

// Tasks, Subtasks & Comments
export * from './tasks/tasks.schemas.js'
export * from './tasks/comments.schemas.js'
export * from './tasks/calendar.schemas.js'
export * from './tasks/calendar.store.js'
export * from './tasks/tasks.domain.js'
export * from './tasks/tasks.store.js'
export * from './tasks/subtasks.store.js'
export * from './tasks/comments.store.js'
export * from './tasks/task-reorder.js'
export * from './tasks/archived-tasks.store.js'
export * from './tasks/all-tasks.store.js'
export { tasksRouter } from './tasks/tasks.routes.js'
export { subtasksRouter } from './tasks/subtasks.routes.js'
export { commentsRouter } from './tasks/comments.routes.js'

// My Focus
export * from './my-focus/my-focus.schemas.js'
export * from './my-focus/my-focus.domain.js'
export * from './my-focus/my-focus.store.js'
export { myFocusRouter } from './my-focus/my-focus.routes.js'

// Seed
export { seedTasksDomain } from './seed/tasks-seed.js'

// Summaries
export {
  getTasksSummariesByProjectIds,
  type TasksProjectSummary,
} from './tasks/tasks-summary.store.js'

// Agent Keys
export * from './agent-keys/agent-keys.schemas.js'
export * from './agent-keys/agent-keys.store.js'
export * from './agent-keys/agent-key-auth.js'
export { agentKeysRouter } from './agent-keys/agent-keys.routes.js'

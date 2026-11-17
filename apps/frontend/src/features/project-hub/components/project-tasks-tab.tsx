import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  ProjectBoard,
  ProjectMilestones,
  ProjectTable,
  type MilestoneWithCounts,
  type TaskRecord,
} from '@/features/tasks'

export type TasksSubView = 'board' | 'table' | 'milestones'

interface ProjectTasksTabProps {
  projectId: number
  tasks: TaskRecord[]
  milestonesPromise?: Promise<MilestoneWithCounts[]>
  view: TasksSubView
  isArchived: boolean
  onViewChange: (view: TasksSubView) => void
  onSelectTask: (task: TaskRecord) => void
  onTasksChange: (next: TaskRecord[]) => void
}

export function ProjectTasksTab({
  projectId,
  tasks,
  milestonesPromise,
  view,
  isArchived,
  onViewChange,
  onSelectTask,
  onTasksChange,
}: ProjectTasksTabProps) {
  return (
    <div className="space-y-4">
      <Tabs value={view} onValueChange={(v) => onViewChange(v as TasksSubView)}>
        <TabsList>
          <TabsTrigger value="board">Board</TabsTrigger>
          <TabsTrigger value="table">Table</TabsTrigger>
          <TabsTrigger value="milestones">Milestones</TabsTrigger>
        </TabsList>
      </Tabs>

      {view === 'board' && (
        <ProjectBoard
          projectId={projectId}
          tasks={tasks}
          isArchived={isArchived}
          onSelectTask={onSelectTask}
          onTasksChange={onTasksChange}
        />
      )}

      {view === 'table' && (
        <ProjectTable tasks={tasks} isArchived={isArchived} onSelectTask={onSelectTask} />
      )}

      {view === 'milestones' && (
        <ProjectMilestones
          projectId={projectId}
          isArchived={isArchived}
          milestonesPromise={milestonesPromise}
        />
      )}
    </div>
  )
}

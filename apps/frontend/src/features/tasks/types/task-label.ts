export type TaskLabelColor =
  'gray' | 'brown' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'red'

export interface TaskLabelSummary {
  id: number
  name: string
  color: TaskLabelColor
}

export interface TaskLabelRecord extends TaskLabelSummary {
  createdAt: string
}

export interface CreateTaskLabelInput {
  name: string
  color?: TaskLabelColor
}

export interface UpdateTaskLabelInput {
  name?: string
  color?: TaskLabelColor
}

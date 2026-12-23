export type InternStatus = 'active' | 'graduated' | 'inactive'

export interface Intern {
  id: string
  name: string
  email: string
  hire_date: string | null
  status: InternStatus | string
}

export type TaskStatus = 'open' | 'in-progress' | 'completed'

export interface Task {
  id: string
  title: string
  description: string | null
  assigned_to: string | null
  due_date: string | null
  status: TaskStatus | string
}

export interface Submission {
  id: string
  intern_id: string | null
  task_id: string | null
  file_path: string | null
  submitted_at: string | null
  graded: boolean
  feedback: string | null
}

export interface TodoRow {
  id: number
  title: string
}

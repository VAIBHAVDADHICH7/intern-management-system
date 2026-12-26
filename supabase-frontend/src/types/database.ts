export type UserRole = 'supervisor' | 'admin' | 'intern'

export interface UserRoleRow {
  user_id: string
  email: string
  role: UserRole
  created_at?: string
}

export interface SupervisorRecord {
  email: string
  name: string | null
  created_at?: string
}

export type SupervisorMatchType = 'domain' | 'prefix'

export interface SupervisorEmailRule {
  id: string
  match_type: SupervisorMatchType
  pattern: string
  description: string | null
  created_at?: string
}

export type InternStatus = 'active' | 'graduated' | 'inactive'

export interface Intern {
  id: string
  auth_user_id?: string | null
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
  notes?: string | null
  submitted_at: string | null
  graded: boolean
  feedback: string | null
}

export type AttendanceStatus = 'checked-in' | 'checked-out'

export interface AttendanceLog {
  id: string
  intern_id: string
  work_date: string
  checked_in_at: string
  checked_out_at: string | null
  check_in_note: string | null
  check_out_note: string | null
  status: AttendanceStatus | string
  created_at?: string
}

export interface TodoRow {
  id: number
  title: string
}

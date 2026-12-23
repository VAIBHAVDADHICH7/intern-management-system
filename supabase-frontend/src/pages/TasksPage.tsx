import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  MagnifyingGlassIcon,
  PlusIcon,
  ReloadIcon,
  TrashIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { taskSchema } from '../lib/validation'
import type { Intern, Task, TaskStatus } from '../types/database'
import { StatusBadge } from '../components/StatusBadge'
import { AlertBanner } from '../components/AlertBanner'

export default function TasksPage() {
  const queryClient = useQueryClient()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [selectedInternId, setSelectedInternId] = useState('')
  const [dueDate, setDueDate] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all')
  const [feedback, setFeedback] = useState<{
    variant: 'error' | 'success' | 'warning'
    text: string
  } | null>(null)

  const tasksQuery = useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select('*')
      if (error) throw error
      return (data ?? []) as Task[]
    },
  })

  const internsQuery = useQuery({
    queryKey: ['interns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('interns')
        .select('*')
        .order('name', { ascending: true })
      if (error) throw error
      return (data ?? []) as Intern[]
    },
  })

  const interns = useMemo(() => internsQuery.data ?? [], [internsQuery.data])
  const internById = useMemo(
    () => new Map(interns.map((intern) => [intern.id, intern])),
    [interns]
  )

  const createTaskMutation = useMutation({
    mutationFn: async (payload: {
      title: string
      description: string | null
      assigned_to: string | null
      due_date: string | null
    }) => {
      const { error } = await supabase.from('tasks').insert([
        {
          title: payload.title,
          description: payload.description,
          assigned_to: payload.assigned_to,
          due_date: payload.due_date,
          status: 'open',
        },
      ])
      if (error) throw error

      const assignee = payload.assigned_to
        ? internById.get(payload.assigned_to)
        : undefined
      if (assignee) {
        try {
          await supabase.functions.invoke('send-task-assignment-email', {
            body: {
              internEmail: assignee.email,
              internName: assignee.name,
              taskTitle: payload.title,
              taskDescription: payload.description ?? '',
              dueDate: payload.due_date ?? '',
            },
          })
        } catch (err) {
          console.warn('Task assignment email skipped:', err)
        }
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] })
      setTitle('')
      setDescription('')
      setSelectedInternId('')
      setDueDate('')
      setFeedback({ variant: 'success', text: 'Task created successfully.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to create task.',
      })
    },
  })

  const updateStatusMutation = useMutation({
    mutationFn: async (payload: { id: string; status: TaskStatus }) => {
      const { error } = await supabase
        .from('tasks')
        .update({ status: payload.status })
        .eq('id', payload.id)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to update task status.',
      })
    },
  })

  const deleteTaskMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tasks').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] })
      setFeedback({ variant: 'success', text: 'Task deleted.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete task.',
      })
    },
  })

  const handleCreate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)

    const parsed = taskSchema.safeParse({
      title,
      description: description || undefined,
      assigned_to: selectedInternId || undefined,
      due_date: dueDate || undefined,
    })
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid task details.',
      })
      return
    }

    createTaskMutation.mutate({
      title: parsed.data.title,
      description: parsed.data.description || null,
      assigned_to: parsed.data.assigned_to || null,
      due_date: parsed.data.due_date || null,
    })
  }

  const handleDelete = (task: Task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return
    setFeedback(null)
    deleteTaskMutation.mutate(task.id)
  }

  const filteredTasks = useMemo(() => {
    const list = tasksQuery.data ?? []
    const needle = search.trim().toLowerCase()
    return list.filter((task) => {
      const matchesStatus =
        statusFilter === 'all' || task.status === statusFilter
      const assigneeName = task.assigned_to
        ? internById.get(task.assigned_to)?.name ?? ''
        : ''
      const matchesSearch =
        !needle ||
        task.title.toLowerCase().includes(needle) ||
        (task.description ?? '').toLowerCase().includes(needle) ||
        assigneeName.toLowerCase().includes(needle)
      return matchesStatus && matchesSearch
    })
  }, [tasksQuery.data, search, statusFilter, internById])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Tasks</h1>
          <p className="page-description">
            Assign deliverables to interns, set due dates, and track progress
          </p>
        </div>
      </div>

      {feedback && (
        <AlertBanner variant={feedback.variant}>{feedback.text}</AlertBanner>
      )}

      {tasksQuery.error && (
        <AlertBanner variant="warning">
          Could not load tasks:{' '}
          {tasksQuery.error instanceof Error
            ? tasksQuery.error.message
            : 'Please verify the tasks table exists.'}
        </AlertBanner>
      )}

      <div className="two-col-layout">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Assign New Task</h2>
              <p className="card-subtitle">
                Notifies the assigned intern via Edge Function if selected
              </p>
            </div>
          </div>
          <div className="card-body">
            <form onSubmit={handleCreate} className="form-stack" noValidate>
              <div className="form-field">
                <label htmlFor="task-title" className="form-label">
                  Title
                </label>
                <input
                  id="task-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Build onboarding checklist"
                  className="input"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="task-description" className="form-label">
                  Description
                </label>
                <textarea
                  id="task-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Outline expected deliverables and acceptance criteria..."
                  className="textarea"
                />
              </div>

              <div className="form-field">
                <label htmlFor="task-assignee" className="form-label">
                  Assigned Intern
                </label>
                <select
                  id="task-assignee"
                  value={selectedInternId}
                  onChange={(e) => setSelectedInternId(e.target.value)}
                  className="select"
                >
                  <option value="">Unassigned</option>
                  {interns.map((intern) => (
                    <option key={intern.id} value={intern.id}>
                      {intern.name} ({intern.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="task-due-date" className="form-label">
                  Due Date (optional)
                </label>
                <input
                  id="task-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="input"
                />
              </div>

              <button
                type="submit"
                disabled={createTaskMutation.isPending}
                className="btn btn-primary btn-block"
              >
                {createTaskMutation.isPending ? (
                  <ReloadIcon className="spin" />
                ) : (
                  <PlusIcon />
                )}
                {createTaskMutation.isPending ? 'Assigning...' : 'Assign Task'}
              </button>
            </form>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Tasks ({filteredTasks.length})</h2>
              <p className="card-subtitle">Update progress inline or filter by status</p>
            </div>
          </div>

          <div style={{ padding: '14px 22px', borderBottom: '1px solid var(--border-color)' }}>
            <div className="toolbar">
              <div className="search-box">
                <MagnifyingGlassIcon className="search-icon" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tasks or assignees..."
                  className="input search-input"
                  aria-label="Search tasks"
                />
              </div>

              <div className="segmented" role="group" aria-label="Filter by task status">
                {(['all', 'open', 'in-progress', 'completed'] as const).map(
                  (item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setStatusFilter(item)}
                      className={`segmented-btn ${statusFilter === item ? 'is-active' : ''}`}
                      style={{ textTransform: 'capitalize' }}
                    >
                      {item}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="table-wrap">
            {tasksQuery.isLoading ? (
              <div className="empty-state">
                <ReloadIcon className="spin" /> Loading tasks...
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state-title">No tasks found</p>
                <p className="empty-state-desc">
                  Create a task or change the active status filter.
                </p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Assigned To</th>
                    <th>Due Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.map((task) => {
                    const assignee = task.assigned_to
                      ? internById.get(task.assigned_to)
                      : undefined
                    return (
                      <tr key={task.id}>
                        <td>
                          <div className="cell-primary">{task.title}</div>
                          {task.description && (
                            <div className="cell-secondary">{task.description}</div>
                          )}
                        </td>
                        <td>
                          {assignee ? (
                            <div>
                              <div style={{ fontWeight: 500 }}>{assignee.name}</div>
                              <div className="cell-secondary">{assignee.email}</div>
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td>{task.due_date || '—'}</td>
                        <td>
                          <StatusBadge value={task.status || 'open'} />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="row-actions">
                            <select
                              aria-label={`Change status for ${task.title}`}
                              className="select"
                              style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5 }}
                              value={task.status || 'open'}
                              disabled={updateStatusMutation.isPending}
                              onChange={(e) =>
                                updateStatusMutation.mutate({
                                  id: task.id,
                                  status: e.target.value as TaskStatus,
                                })
                              }
                            >
                              <option value="open">Open</option>
                              <option value="in-progress">In Progress</option>
                              <option value="completed">Completed</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDelete(task)}
                              disabled={deleteTaskMutation.isPending}
                              className="btn btn-danger-outline btn-sm"
                              aria-label={`Delete ${task.title}`}
                            >
                              <TrashIcon />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  MagnifyingGlassIcon,
  ReloadIcon,
  UploadIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../../lib/supabase'
import type { Intern, Task, TaskStatus } from '../../types/database'
import { StatusBadge } from '../../components/StatusBadge'
import { AlertBanner } from '../../components/AlertBanner'
import { InternSubmitModal } from '../../components/InternSubmitModal'

interface InternTasksPageProps {
  internProfile: Intern | null
}

export default function InternTasksPage({
  internProfile,
}: InternTasksPageProps) {
  const queryClient = useQueryClient()
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10))
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all')
  const [submitTaskId, setSubmitTaskId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error'
    text: string
  } | null>(null)

  const tasksQuery = useQuery({
    queryKey: ['intern-tasks', internProfile?.id],
    enabled: Boolean(internProfile?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .eq('assigned_to', internProfile!.id)
      if (error) throw error
      return (data ?? []) as Task[]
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
      void queryClient.invalidateQueries({ queryKey: ['intern-tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] })
      setFeedback({ variant: 'success', text: 'Task progress updated.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to update task.',
      })
    },
  })

  const allTasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data])

  const filteredTasks = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return allTasks.filter((task) => {
      const matchesStatus =
        statusFilter === 'all' || task.status === statusFilter
      const matchesSearch =
        !needle ||
        task.title.toLowerCase().includes(needle) ||
        (task.description ?? '').toLowerCase().includes(needle)
      return matchesStatus && matchesSearch
    })
  }, [allTasks, search, statusFilter])

  if (!internProfile) {
    return (
      <AlertBanner variant="info">
        Your intern profile has not been added to the roster yet. Ask an admin to
        register your email so assigned tasks appear here.
      </AlertBanner>
    )
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Assigned Tasks</h1>
          <p className="page-description">
            View tasks assigned to you, update status, and submit deliverables
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={allTasks.length === 0}
          onClick={() => setSubmitTaskId(allTasks[0]?.id ?? '')}
        >
          <UploadIcon />
          Submit Deliverable
        </button>
      </div>

      {feedback && (
        <AlertBanner variant={feedback.variant}>{feedback.text}</AlertBanner>
      )}

      {tasksQuery.error && (
        <AlertBanner variant="warning">
          {tasksQuery.error instanceof Error
            ? tasksQuery.error.message
            : 'Unable to load your tasks.'}
        </AlertBanner>
      )}

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Tasks ({filteredTasks.length})</h2>
            <p className="card-subtitle">
              Only tasks assigned directly to {internProfile.name} are visible
            </p>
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
                placeholder="Search my tasks..."
                className="input search-input"
                aria-label="Search my tasks"
              />
            </div>
            <div className="segmented" role="group" aria-label="Filter tasks by status">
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
              <ReloadIcon className="spin" /> Loading your tasks...
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-title">No tasks found</p>
              <p className="empty-state-desc">
                No tasks assigned to you match the current filter.
              </p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Progress & Submit</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.map((task) => {
                  const isOverdue = Boolean(
                    task.due_date &&
                      task.status !== 'completed' &&
                      task.due_date.slice(0, 10) < todayIso
                  )
                  return (
                    <tr key={task.id}>
                      <td>
                        <div className="cell-primary">{task.title}</div>
                        {task.description && (
                          <div className="cell-secondary">{task.description}</div>
                        )}
                      </td>
                      <td>
                        {task.due_date ? (
                          <span className={isOverdue ? 'overdue-text' : undefined}>
                            {task.due_date}
                            {isOverdue ? ' (Overdue)' : ''}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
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
                            className="btn btn-primary btn-sm"
                            onClick={() => setSubmitTaskId(task.id)}
                          >
                            <UploadIcon />
                            Submit Work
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

      {submitTaskId !== null && (
        <InternSubmitModal
          intern={internProfile}
          tasks={allTasks}
          initialTaskId={submitTaskId}
          onClose={() => setSubmitTaskId(null)}
          onSubmitted={(msg) => setFeedback({ variant: 'success', text: msg })}
        />
      )}
    </div>
  )
}

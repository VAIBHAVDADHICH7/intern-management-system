import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CheckCircledIcon,
  FileTextIcon,
  PersonIcon,
  ReloadIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import type { Intern, Submission, Task } from '../types/database'
import { StatusBadge } from '../components/StatusBadge'
import { AlertBanner } from '../components/AlertBanner'

export default function Dashboard() {
  const [view, setView] = useState<'interns' | 'tasks' | 'submissions'>('interns')

  const internsQuery = useQuery({
    queryKey: ['dashboard-interns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('interns')
        .select('*')
        .order('name', { ascending: true })
      if (error) throw error
      return (data ?? []) as Intern[]
    },
  })

  const tasksQuery = useQuery({
    queryKey: ['dashboard-tasks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select('*')
      if (error) throw error
      return (data ?? []) as Task[]
    },
  })

  const submissionsQuery = useQuery({
    queryKey: ['dashboard-submissions'],
    queryFn: async () => {
      const { data, error } = await supabase.from('submissions').select('*')
      if (error) throw error
      return (data ?? []) as Submission[]
    },
  })

  const interns = useMemo(() => internsQuery.data ?? [], [internsQuery.data])
  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data])
  const submissions = useMemo(
    () => submissionsQuery.data ?? [],
    [submissionsQuery.data]
  )

  const internById = useMemo(
    () => new Map(interns.map((intern) => [intern.id, intern])),
    [interns]
  )
  const taskById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks]
  )

  const metrics = useMemo(
    () => ({
      interns: {
        total: interns.length,
        active: interns.filter((i) => i.status === 'active').length,
        graduated: interns.filter((i) => i.status === 'graduated').length,
      },
      tasks: {
        total: tasks.length,
        open: tasks.filter((t) => t.status === 'open').length,
        inProgress: tasks.filter((t) => t.status === 'in-progress').length,
        completed: tasks.filter((t) => t.status === 'completed').length,
      },
      submissions: {
        total: submissions.length,
        graded: submissions.filter((s) => s.graded).length,
        pending: submissions.filter((s) => !s.graded).length,
      },
    }),
    [interns, tasks, submissions]
  )

  const firstError =
    internsQuery.error || tasksQuery.error || submissionsQuery.error
  const isLoading =
    internsQuery.isLoading || tasksQuery.isLoading || submissionsQuery.isLoading

  const handleRefresh = () => {
    void internsQuery.refetch()
    void tasksQuery.refetch()
    void submissionsQuery.refetch()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-description">
            Live overview of intern progress, assigned tasks, and submission reviews
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleRefresh}
          disabled={isLoading}
        >
          <ReloadIcon className={isLoading ? 'spin' : undefined} />
          Refresh
        </button>
      </div>

      {firstError && (
        <AlertBanner variant="warning">
          Could not load workspace metrics:{' '}
          {firstError instanceof Error
            ? firstError.message
            : 'Database tables may not be created yet.'}
        </AlertBanner>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total Interns</span>
            <span className="stat-icon">
              <PersonIcon />
            </span>
          </div>
          <div className="stat-value">{metrics.interns.total}</div>
          <div className="stat-meta">
            <span className="stat-chip">Active: {metrics.interns.active}</span>
            <span className="stat-chip">Graduated: {metrics.interns.graduated}</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Tasks</span>
            <span className="stat-icon">
              <CheckCircledIcon />
            </span>
          </div>
          <div className="stat-value">{metrics.tasks.total}</div>
          <div className="stat-meta">
            <span className="stat-chip">Open: {metrics.tasks.open}</span>
            <span className="stat-chip">In Progress: {metrics.tasks.inProgress}</span>
            <span className="stat-chip">Done: {metrics.tasks.completed}</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Submissions</span>
            <span className="stat-icon">
              <FileTextIcon />
            </span>
          </div>
          <div className="stat-value">{metrics.submissions.total}</div>
          <div className="stat-meta">
            <span className="stat-chip">Graded: {metrics.submissions.graded}</span>
            <span className="stat-chip">Pending: {metrics.submissions.pending}</span>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Activity</h2>
            <p className="card-subtitle">
              Switch views to inspect current records across each entity
            </p>
          </div>
          <div className="segmented" role="tablist" aria-label="Dashboard overview">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'interns'}
              onClick={() => setView('interns')}
              className={`segmented-btn ${view === 'interns' ? 'is-active' : ''}`}
            >
              Interns ({interns.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'tasks'}
              onClick={() => setView('tasks')}
              className={`segmented-btn ${view === 'tasks' ? 'is-active' : ''}`}
            >
              Tasks ({tasks.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'submissions'}
              onClick={() => setView('submissions')}
              className={`segmented-btn ${view === 'submissions' ? 'is-active' : ''}`}
            >
              Submissions ({submissions.length})
            </button>
          </div>
        </div>

        {view === 'interns' && (
          <div className="table-wrap">
            {interns.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state-title">No interns yet</p>
                <p className="empty-state-desc">
                  Add interns from the Interns section to see them here.
                </p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Intern</th>
                    <th>Email</th>
                    <th>Hire Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {interns.map((intern) => (
                    <tr key={intern.id}>
                      <td className="cell-primary">{intern.name}</td>
                      <td>{intern.email}</td>
                      <td>{intern.hire_date || '—'}</td>
                      <td>
                        <StatusBadge value={intern.status || 'active'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {view === 'tasks' && (
          <div className="table-wrap">
            {tasks.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state-title">No tasks yet</p>
                <p className="empty-state-desc">
                  Assign tasks from the Tasks section to track progress.
                </p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Assigned To</th>
                    <th>Due Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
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
                        <td>{assignee ? assignee.name : 'Unassigned'}</td>
                        <td>{task.due_date || '—'}</td>
                        <td>
                          <StatusBadge value={task.status || 'open'} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {view === 'submissions' && (
          <div className="table-wrap">
            {submissions.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state-title">No submissions yet</p>
                <p className="empty-state-desc">
                  Submissions will appear here once interns submit task work.
                </p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Intern</th>
                    <th>Task</th>
                    <th>Submitted</th>
                    <th>Review Status</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((submission) => {
                    const intern = submission.intern_id
                      ? internById.get(submission.intern_id)
                      : undefined
                    const task = submission.task_id
                      ? taskById.get(submission.task_id)
                      : undefined
                    return (
                      <tr key={submission.id}>
                        <td className="cell-primary">
                          {intern ? intern.name : 'Unknown intern'}
                        </td>
                        <td>{task ? task.title : submission.file_path || '—'}</td>
                        <td>
                          {submission.submitted_at
                            ? new Date(submission.submitted_at).toLocaleDateString()
                            : '—'}
                        </td>
                        <td>
                          <StatusBadge
                            value={submission.graded ? 'graded' : 'pending'}
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

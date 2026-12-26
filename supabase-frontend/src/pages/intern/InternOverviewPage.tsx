import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircledIcon,
  ClockIcon,
  FileTextIcon,
  ReloadIcon,
  UploadIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../../lib/supabase'
import type {
  AttendanceLog,
  Intern,
  Submission,
  Task,
  TaskStatus,
} from '../../types/database'
import { StatusBadge } from '../../components/StatusBadge'
import { AlertBanner } from '../../components/AlertBanner'
import { CalendarWidget } from '../../components/CalendarWidget'
import { ShiftCheckInCard } from '../../components/ShiftCheckInCard'
import { InternSubmitModal } from '../../components/InternSubmitModal'

interface InternOverviewPageProps {
  userEmail: string | null
  internProfile: Intern | null
}

function formatShiftDuration(startIso: string, endIso: string | null): string {
  if (!endIso) return 'Active'
  const diffMs = Math.max(0, new Date(endIso).getTime() - new Date(startIso).getTime())
  const mins = Math.floor(diffMs / 60000)
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`
}

export default function InternOverviewPage({
  userEmail,
  internProfile,
}: InternOverviewPageProps) {
  const queryClient = useQueryClient()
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

  const submissionsQuery = useQuery({
    queryKey: ['intern-submissions', internProfile?.id],
    enabled: Boolean(internProfile?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('submissions')
        .select('*')
        .eq('intern_id', internProfile!.id)
        .order('submitted_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as Submission[]
    },
  })

  const attendanceQuery = useQuery({
    queryKey: ['intern-attendance', internProfile?.id],
    enabled: Boolean(internProfile?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance_logs')
        .select('*')
        .eq('intern_id', internProfile!.id)
        .order('checked_in_at', { ascending: false })
        .limit(15)
      if (error) throw error
      return (data ?? []) as AttendanceLog[]
    },
  })

  const updateTaskStatusMutation = useMutation({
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
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Could not update task status.',
      })
    },
  })

  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data])
  const submissions = useMemo(
    () => submissionsQuery.data ?? [],
    [submissionsQuery.data]
  )
  const attendanceLogs = useMemo(
    () => attendanceQuery.data ?? [],
    [attendanceQuery.data]
  )

  const activeShift = useMemo(
    () =>
      attendanceLogs.find(
        (log) => log.status === 'checked-in' && !log.checked_out_at
      ) ?? null,
    [attendanceLogs]
  )

  const stats = useMemo(() => {
    const open = tasks.filter((t) => t.status === 'open').length
    const inProgress = tasks.filter((t) => t.status === 'in-progress').length
    const completed = tasks.filter((t) => t.status === 'completed').length
    const graded = submissions.filter((s) => s.graded).length
    const pending = submissions.filter((s) => !s.graded).length
    return {
      totalTasks: tasks.length,
      inFlight: open + inProgress,
      completed,
      graded,
      pending,
    }
  }, [tasks, submissions])

  if (!internProfile) {
    return (
      <div className="card">
        <div className="card-header">
          <div>
            <h1 className="card-title">Intern Portal — Account Pending Setup</h1>
            <p className="card-subtitle">
              Signed in as {userEmail || 'your account'} (restricted Intern access)
            </p>
          </div>
        </div>
        <div className="card-body">
          <AlertBanner variant="info">
            Your account is currently signed in with restricted{' '}
            <strong>Intern Portal</strong> access, and no matching intern roster
            entry was found for <code>{userEmail || 'this email'}</code>.
          </AlertBanner>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12 }}>
            Ask your supervisor/admin to add your email in the{' '}
            <strong>Interns</strong> directory so your assigned tasks, submissions,
            and daily check-in logs appear here automatically.
          </p>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Are you a supervisor? Add your email ID (or domain rule) to{' '}
            <code>public.supervisors</code> or{' '}
            <code>public.supervisor_email_rules</code> in the Supabase SQL Editor
            to unlock the Supervisor Console automatically.
          </p>
        </div>
      </div>
    )
  }

  const firstError =
    tasksQuery.error || submissionsQuery.error || attendanceQuery.error

  return (
    <div>
      <section className="dashboard-hero" aria-label="Intern personal workspace">
        <div className="hero-top-row">
          <div>
            <div className="hero-kicker">Intern Workspace · Restricted Access</div>
            <h1 className="page-title">Welcome, {internProfile.name}</h1>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                void tasksQuery.refetch()
                void submissionsQuery.refetch()
                void attendanceQuery.refetch()
              }}
            >
              <ReloadIcon />
              Refresh
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={tasks.length === 0}
              onClick={() => setSubmitTaskId(tasks[0]?.id ?? '')}
            >
              <UploadIcon />
              Submit Work
            </button>
          </div>
        </div>

        <ShiftCheckInCard
          intern={internProfile}
          activeShift={activeShift}
          onStatusChange={(text, variant = 'success') =>
            setFeedback({ variant, text })
          }
        />

        <div className="kpi-grid-4" style={{ marginTop: 16 }}>
          <div className="kpi-card">
            <div>
              <div className="kpi-label">My Tasks</div>
              <div className="kpi-value">{stats.totalTasks}</div>
            </div>
            <span className="kpi-emblem is-teal" aria-hidden="true">
              <CheckCircledIcon width={20} height={20} />
            </span>
          </div>

          <div className="kpi-card">
            <div>
              <div className="kpi-label">Active / Open</div>
              <div className="kpi-value">{stats.inFlight}</div>
            </div>
            <span className="kpi-emblem is-sky" aria-hidden="true">
              <ClockIcon width={20} height={20} />
            </span>
          </div>

          <div className="kpi-card">
            <div>
              <div className="kpi-label">Completed</div>
              <div className="kpi-value">{stats.completed}</div>
            </div>
            <span className="kpi-emblem is-emerald" aria-hidden="true">
              <CheckCircledIcon width={20} height={20} />
            </span>
          </div>

          <div className="kpi-card">
            <div>
              <div className="kpi-label">Graded / Pending</div>
              <div className="kpi-value">
                {stats.graded}
                <span style={{ fontSize: 14, color: 'var(--text-muted)', marginLeft: 6 }}>
                  / {stats.pending} pending
                </span>
              </div>
            </div>
            <span className="kpi-emblem is-amber" aria-hidden="true">
              <FileTextIcon width={20} height={20} />
            </span>
          </div>
        </div>
      </section>

      {feedback && (
        <AlertBanner variant={feedback.variant}>{feedback.text}</AlertBanner>
      )}

      {firstError && (
        <AlertBanner variant="warning">
          {firstError instanceof Error
            ? firstError.message
            : 'Some workspace data could not be loaded.'}
        </AlertBanner>
      )}

      <div className="dashboard-middle-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">My Assigned Tasks</h2>
              <p className="card-subtitle">
                Update progress or submit a deliverable directly
              </p>
            </div>
          </div>
          <div className="table-wrap">
            {tasks.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state-title">No tasks assigned yet</p>
                <p className="empty-state-desc">
                  Tasks assigned to you by your supervisor will appear here.
                </p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Due Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <div className="cell-primary">{task.title}</div>
                        {task.description && (
                          <div className="cell-secondary">{task.description}</div>
                        )}
                      </td>
                      <td>{task.due_date || '—'}</td>
                      <td>
                        <StatusBadge value={task.status || 'open'} />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="row-actions">
                          <select
                            aria-label={`Status for ${task.title}`}
                            className="select"
                            style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5 }}
                            value={task.status || 'open'}
                            disabled={updateTaskStatusMutation.isPending}
                            onChange={(e) =>
                              updateTaskStatusMutation.mutate({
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
                            Submit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <CalendarWidget tasks={tasks} />
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">My Recent Check-Ins & Check-Offs</h2>
            <p className="card-subtitle">
              Your personal attendance history and daily shift notes
            </p>
          </div>
        </div>
        <div className="table-wrap">
          {attendanceLogs.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-title">No attendance logs yet</p>
              <p className="empty-state-desc">
                Click Check In above to record your first shift.
              </p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Check In</th>
                  <th>Check Off</th>
                  <th>Duration</th>
                  <th>Status</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {attendanceLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="cell-primary">{log.work_date}</td>
                    <td>
                      {new Date(log.checked_in_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td>
                      {log.checked_out_at
                        ? new Date(log.checked_out_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                    <td>{formatShiftDuration(log.checked_in_at, log.checked_out_at)}</td>
                    <td>
                      <StatusBadge value={log.status} />
                    </td>
                    <td style={{ maxWidth: 280 }}>
                      {log.check_in_note && (
                        <div className="cell-secondary">In: {log.check_in_note}</div>
                      )}
                      {log.check_out_note && (
                        <div className="cell-secondary">Out: {log.check_out_note}</div>
                      )}
                      {!log.check_in_note && !log.check_out_note && '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {submitTaskId !== null && (
        <InternSubmitModal
          intern={internProfile}
          tasks={tasks}
          initialTaskId={submitTaskId}
          onClose={() => setSubmitTaskId(null)}
          onSubmitted={(msg) => setFeedback({ variant: 'success', text: msg })}
        />
      )}
    </div>
  )
}

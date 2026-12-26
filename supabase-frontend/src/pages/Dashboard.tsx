import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ActivityLogIcon,
  CalendarIcon,
  CheckCircledIcon,
  DownloadIcon,
  FileTextIcon,
  PersonIcon,
  ReloadIcon,
  UploadIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { downloadCsv } from '../lib/csv'
import type { AttendanceLog, Intern, Submission, Task } from '../types/database'
import { StatusBadge } from '../components/StatusBadge'
import { AlertBanner } from '../components/AlertBanner'
import { CalendarWidget } from '../components/CalendarWidget'
import {
  BulkImportModal,
  type BulkImportEntity,
} from '../components/BulkImportModal'

export default function Dashboard() {
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10))
  const [view, setView] = useState<
    'interns' | 'tasks' | 'submissions' | 'attendance'
  >('interns')
  const [importEntity, setImportEntity] = useState<BulkImportEntity | null>(null)
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null)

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

  const attendanceQuery = useQuery({
    queryKey: ['dashboard-attendance'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance_logs')
        .select('*')
        .order('checked_in_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return (data ?? []) as AttendanceLog[]
    },
  })

  const interns = useMemo(() => internsQuery.data ?? [], [internsQuery.data])
  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data])
  const submissions = useMemo(
    () => submissionsQuery.data ?? [],
    [submissionsQuery.data]
  )
  const attendanceLogs = useMemo(
    () => attendanceQuery.data ?? [],
    [attendanceQuery.data]
  )

  const internById = useMemo(
    () => new Map(interns.map((intern) => [intern.id, intern])),
    [interns]
  )
  const taskById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks]
  )

  const metrics = useMemo(() => {
    const activeInterns = interns.filter((i) => i.status === 'active').length
    const graduatedInterns = interns.filter((i) => i.status === 'graduated').length
    const openTasks = tasks.filter((t) => t.status === 'open').length
    const inProgressTasks = tasks.filter((t) => t.status === 'in-progress').length
    const completedTasks = tasks.filter((t) => t.status === 'completed').length
    const overdueTasks = tasks.filter(
      (t) =>
        t.due_date &&
        t.status !== 'completed' &&
        t.due_date.slice(0, 10) < todayIso
    ).length
    const gradedSubmissions = submissions.filter((s) => s.graded).length
    const pendingSubmissions = submissions.filter((s) => !s.graded).length
    const checkedInNow = attendanceLogs.filter(
      (a) => a.status === 'checked-in' && !a.checked_out_at
    ).length
    const shiftsToday = attendanceLogs.filter(
      (a) => a.work_date === todayIso
    ).length

    const completionPct =
      tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0

    return {
      interns: {
        total: interns.length,
        active: activeInterns,
        graduated: graduatedInterns,
      },
      tasks: {
        total: tasks.length,
        open: openTasks,
        inProgress: inProgressTasks,
        completed: completedTasks,
        inFlight: openTasks + inProgressTasks,
        overdue: overdueTasks,
        completionPct,
      },
      submissions: {
        total: submissions.length,
        graded: gradedSubmissions,
        pending: pendingSubmissions,
      },
      attendance: {
        checkedInNow,
        shiftsToday,
      },
    }
  }, [interns, tasks, submissions, attendanceLogs, todayIso])

  const upcomingDeadlines = useMemo(() => {
    return tasks
      .filter((t) => t.status !== 'completed')
      .slice()
      .sort((a, b) => {
        if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date)
        if (a.due_date) return -1
        if (b.due_date) return 1
        return 0
      })
      .slice(0, 6)
  }, [tasks])

  const firstError =
    internsQuery.error ||
    tasksQuery.error ||
    submissionsQuery.error ||
    attendanceQuery.error
  const isLoading =
    internsQuery.isLoading ||
    tasksQuery.isLoading ||
    submissionsQuery.isLoading ||
    attendanceQuery.isLoading

  const handleRefresh = () => {
    void internsQuery.refetch()
    void tasksQuery.refetch()
    void submissionsQuery.refetch()
    void attendanceQuery.refetch()
  }

  const handleExportCurrentView = () => {
    if (view === 'interns') {
      downloadCsv(
        'dashboard-interns.csv',
        ['id', 'name', 'email', 'status', 'hire_date'],
        interns.map((i) => [i.id, i.name, i.email, i.status, i.hire_date])
      )
      return
    }
    if (view === 'tasks') {
      downloadCsv(
        'dashboard-tasks.csv',
        ['id', 'title', 'assignee', 'due_date', 'status'],
        tasks.map((t) => [
          t.id,
          t.title,
          t.assigned_to ? internById.get(t.assigned_to)?.name ?? '' : '',
          t.due_date,
          t.status,
        ])
      )
      return
    }
    if (view === 'attendance') {
      downloadCsv(
        'dashboard-attendance.csv',
        [
          'id',
          'intern',
          'work_date',
          'checked_in_at',
          'checked_out_at',
          'status',
          'check_in_note',
          'check_out_note',
        ],
        attendanceLogs.map((a) => [
          a.id,
          internById.get(a.intern_id)?.name ?? a.intern_id,
          a.work_date,
          a.checked_in_at,
          a.checked_out_at,
          a.status,
          a.check_in_note,
          a.check_out_note,
        ])
      )
      return
    }
    downloadCsv(
      'dashboard-submissions.csv',
      ['id', 'intern', 'task', 'file_path', 'submitted_at', 'graded'],
      submissions.map((s) => [
        s.id,
        s.intern_id ? internById.get(s.intern_id)?.name ?? '' : '',
        s.task_id ? taskById.get(s.task_id)?.title ?? '' : '',
        s.file_path,
        s.submitted_at,
        s.graded,
      ])
    )
  }

  return (
    <div>
      {/* Hero Band with Quick Admin Actions & 4 KPI Cards */}
      <section className="dashboard-hero" aria-label="Admin command center">
        <div className="hero-top-row">
          <div>
            <div className="hero-kicker">Admin Command Center</div>
            <h1 className="page-title">Operations Overview</h1>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setImportEntity('interns')}
            >
              <UploadIcon />
              Bulk Import Interns
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setImportEntity('tasks')}
            >
              <UploadIcon />
              Bulk Import Tasks
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRefresh}
              disabled={isLoading}
            >
              <ReloadIcon className={isLoading ? 'spin' : undefined} />
              Refresh
            </button>
          </div>
        </div>

        <div className="kpi-grid-4">
          <div className="kpi-card">
            <div>
              <div className="kpi-label">Total Interns</div>
              <div className="kpi-value">{metrics.interns.total}</div>
            </div>
            <span className="kpi-emblem is-teal" aria-hidden="true">
              <PersonIcon width={20} height={20} />
            </span>
          </div>

          <div className="kpi-card">
            <div>
              <div className="kpi-label">Checked In Now</div>
              <div className="kpi-value">
                {metrics.attendance.checkedInNow}
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: 'var(--text-muted)',
                    marginLeft: 8,
                  }}
                >
                  / {metrics.interns.active} active
                </span>
              </div>
            </div>
            <span className="kpi-emblem is-emerald" aria-hidden="true">
              <ActivityLogIcon width={20} height={20} />
            </span>
          </div>

          <div className="kpi-card">
            <div>
              <div className="kpi-label">Open / Overdue Tasks</div>
              <div className="kpi-value">
                {metrics.tasks.inFlight}
                {metrics.tasks.overdue > 0 && (
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--danger-text)',
                      marginLeft: 8,
                    }}
                  >
                    ({metrics.tasks.overdue} overdue)
                  </span>
                )}
              </div>
            </div>
            <span className="kpi-emblem is-sky" aria-hidden="true">
              <CheckCircledIcon width={20} height={20} />
            </span>
          </div>

          <div className="kpi-card">
            <div>
              <div className="kpi-label">Pending Reviews</div>
              <div className="kpi-value">{metrics.submissions.pending}</div>
            </div>
            <span className="kpi-emblem is-amber" aria-hidden="true">
              <FileTextIcon width={20} height={20} />
            </span>
          </div>
        </div>
      </section>

      {feedbackMsg && (
        <AlertBanner variant="success">{feedbackMsg}</AlertBanner>
      )}

      {firstError && (
        <AlertBanner variant="warning">
          Could not load live database metrics:{' '}
          {firstError instanceof Error
            ? firstError.message
            : 'Database tables may not be created yet.'}
        </AlertBanner>
      )}

      {/* Middle Asymmetric Section: Operations Overview + Calendar */}
      <div className="dashboard-middle-grid">
        <section className="overview-panel" aria-label="Cohort operations overview">
          <div className="overview-header">
            <h2 className="overview-title">Cohort Operations Overview</h2>
            <p className="overview-subtitle">Live admin SLA & attendance · today</p>
          </div>

          <div className="overview-highlight">
            Total Cohort Members : {metrics.interns.total}
          </div>

          <div className="overview-split">
            <div className="overview-subcard">
              <div className="overview-subcard-head">
                <span>Checked in today</span>
                <span className="overview-subcard-num">
                  {metrics.attendance.shiftsToday}
                </span>
              </div>
              <div className="overview-subcard-row">
                <span>Currently active</span>
                <span>{metrics.attendance.checkedInNow}</span>
              </div>
            </div>

            <div className="overview-subcard">
              <div className="overview-subcard-head">
                <span>Submissions graded</span>
                <span className="overview-subcard-num">
                  {metrics.submissions.graded}
                </span>
              </div>
              <div className="overview-subcard-row">
                <span>Review backlog</span>
                <span>{metrics.submissions.pending}</span>
              </div>
            </div>
          </div>

          <div className="progress-card">
            <div className="progress-card-top">
              <span>Overall task completion</span>
              <span>
                {metrics.tasks.completed} / {metrics.tasks.total} (
                {metrics.tasks.completionPct}%)
              </span>
            </div>
            <div className="progress-track" aria-hidden="true">
              <div
                className="progress-fill"
                style={{ width: `${metrics.tasks.completionPct}%` }}
              />
            </div>
          </div>

          <div className="overview-legend">
            <div>
              <strong>Attendance today:</strong> Interns who checked in through
              the Intern Portal ({metrics.attendance.checkedInNow} still on shift).
            </div>
            <div>
              <strong>Tasks in flight:</strong> {metrics.tasks.inFlight} open or
              in-progress tasks ({metrics.tasks.overdue} past due date).
            </div>
            <div>
              <strong>Roster breakdown:</strong> {metrics.interns.active} active
              interns and {metrics.interns.graduated} graduated alumni.
            </div>
          </div>
        </section>

        <CalendarWidget tasks={tasks} />
      </div>

      {/* Bottom Two-Column Section: Directory Switcher + Deadlines Due */}
      <div className="dashboard-bottom-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Cohort Directory</h2>
              <p className="card-subtitle">
                Inspect records, attendance logs, or export the active view to CSV
              </p>
            </div>
            <div className="header-actions">
              <div className="segmented" role="tablist" aria-label="Directory view">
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
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'attendance'}
                  onClick={() => setView('attendance')}
                  className={`segmented-btn ${view === 'attendance' ? 'is-active' : ''}`}
                >
                  Attendance ({attendanceLogs.length})
                </button>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExportCurrentView}
              >
                <DownloadIcon />
                CSV
              </button>
            </div>
          </div>

          {view === 'interns' && (
            <div className="table-wrap">
              {interns.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-state-title">No interns yet</p>
                  <p className="empty-state-desc">
                    Use Bulk Import Interns above or open the Interns tab.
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
                    Use Bulk Import Tasks above or open the Tasks tab.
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
                              <div className="cell-secondary">
                                {task.description}
                              </div>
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
                    Submissions appear here once intern deliverables are logged.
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
                              ? new Date(
                                  submission.submitted_at
                                ).toLocaleDateString()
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

          {view === 'attendance' && (
            <div className="table-wrap">
              {attendanceLogs.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-state-title">No check-ins logged yet</p>
                  <p className="empty-state-desc">
                    Intern shift check-ins and check-offs appear here in real time.
                  </p>
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Intern</th>
                      <th>Date</th>
                      <th>Check In</th>
                      <th>Check Off</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceLogs.map((log) => {
                      const intern = internById.get(log.intern_id)
                      return (
                        <tr key={log.id}>
                          <td>
                            <div className="cell-primary">
                              {intern ? intern.name : 'Intern'}
                            </div>
                            {log.check_in_note && (
                              <div className="cell-secondary">
                                {log.check_in_note}
                              </div>
                            )}
                          </td>
                          <td>{log.work_date}</td>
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
                          <td>
                            <StatusBadge value={log.status} />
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

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Admin Action Queue</h2>
              <p className="card-subtitle">
                Upcoming & overdue tasks across the cohort
              </p>
            </div>
            <CalendarIcon style={{ color: 'var(--primary)' }} />
          </div>

          {upcomingDeadlines.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-title">All caught up</p>
              <p className="empty-state-desc">
                No open or in-progress tasks are waiting right now.
              </p>
            </div>
          ) : (
            <div className="due-list">
              {upcomingDeadlines.map((task) => {
                const assignee = task.assigned_to
                  ? internById.get(task.assigned_to)
                  : undefined
                const isOverdue = Boolean(
                  task.due_date && task.due_date.slice(0, 10) < todayIso
                )
                return (
                  <div key={task.id} className="due-item">
                    <div style={{ minWidth: 0 }}>
                      <div className="cell-primary">{task.title}</div>
                      <div className="cell-secondary">
                        {assignee ? assignee.name : 'Unassigned'} ·{' '}
                        {task.due_date ? (
                          <span className={isOverdue ? 'overdue-text' : undefined}>
                            Due {task.due_date}
                            {isOverdue ? ' (Overdue)' : ''}
                          </span>
                        ) : (
                          'No due date'
                        )}
                      </div>
                    </div>
                    <StatusBadge value={task.status || 'open'} />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {importEntity && (
        <BulkImportModal
          entity={importEntity}
          existingInterns={interns}
          onClose={() => setImportEntity(null)}
          onImported={(summary) => setFeedbackMsg(summary)}
        />
      )}
    </div>
  )
}

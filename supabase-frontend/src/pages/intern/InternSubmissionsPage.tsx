import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CheckCircledIcon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ReloadIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../../lib/supabase'
import {
  formatDeliverableLabel,
  getSubmissionDownloadUrl,
  isStorageDeliverable,
} from '../../lib/storage'
import type { Intern, Submission, Task } from '../../types/database'
import { StatusBadge } from '../../components/StatusBadge'
import { AlertBanner } from '../../components/AlertBanner'
import { InternSubmitModal } from '../../components/InternSubmitModal'

interface InternSubmissionsPageProps {
  internProfile: Intern | null
}

export default function InternSubmissionsPage({
  internProfile,
}: InternSubmissionsPageProps) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending' | 'graded'>('all')
  const [isSubmitOpen, setIsSubmitOpen] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const handleOpenDeliverable = async (filePath: string) => {
    setDownloadError(null)
    try {
      const url = await getSubmissionDownloadUrl(filePath)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to open deliverable.'
      )
    }
  }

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

  const submissions = useMemo(
    () => submissionsQuery.data ?? [],
    [submissionsQuery.data]
  )
  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data])
  const taskById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks]
  )

  const counts = useMemo(
    () => ({
      total: submissions.length,
      pending: submissions.filter((s) => !s.graded).length,
      graded: submissions.filter((s) => s.graded).length,
    }),
    [submissions]
  )

  const filteredSubmissions = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return submissions.filter((sub) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'graded' && sub.graded) ||
        (filter === 'pending' && !sub.graded)
      const taskTitle = sub.task_id ? taskById.get(sub.task_id)?.title ?? '' : ''
      const matchesSearch =
        !needle ||
        taskTitle.toLowerCase().includes(needle) ||
        (sub.file_path ?? '').toLowerCase().includes(needle) ||
        (sub.notes ?? '').toLowerCase().includes(needle)
      return matchesFilter && matchesSearch
    })
  }, [submissions, filter, search, taskById])

  if (!internProfile) {
    return (
      <AlertBanner variant="info">
        Your intern profile has not been added to the roster yet. Ask an admin to
        register your email to submit deliverables.
      </AlertBanner>
    )
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Submissions</h1>
          <p className="page-description">
            Track deliverables you have submitted and read supervisor feedback
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={tasks.length === 0}
          onClick={() => {
            setFeedback(null)
            setIsSubmitOpen(true)
          }}
        >
          <PlusIcon />
          New Submission
        </button>
      </div>

      {feedback && <AlertBanner variant="success">{feedback}</AlertBanner>}
      {downloadError && <AlertBanner variant="error">{downloadError}</AlertBanner>}

      {submissionsQuery.error && (
        <AlertBanner variant="warning">
          {submissionsQuery.error instanceof Error
            ? submissionsQuery.error.message
            : 'Unable to load your submissions.'}
        </AlertBanner>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Submitted</span>
            <span className="stat-icon">
              <FileTextIcon />
            </span>
          </div>
          <div className="stat-value">{counts.total}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Awaiting Review</span>
            <span className="stat-icon">
              <ClockIcon />
            </span>
          </div>
          <div className="stat-value">{counts.pending}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Reviewed & Graded</span>
            <span className="stat-icon">
              <CheckCircledIcon />
            </span>
          </div>
          <div className="stat-value">{counts.graded}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Submission History ({filteredSubmissions.length})
            </h2>
            <p className="card-subtitle">
              Scoped exclusively to {internProfile.name}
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
                placeholder="Search task, link, or note..."
                className="input search-input"
                aria-label="Search my submissions"
              />
            </div>
            <div className="segmented" role="group" aria-label="Filter submissions">
              {(['all', 'pending', 'graded'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={`segmented-btn ${filter === item ? 'is-active' : ''}`}
                  style={{ textTransform: 'capitalize' }}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="table-wrap">
          {submissionsQuery.isLoading ? (
            <div className="empty-state">
              <ReloadIcon className="spin" /> Loading your submissions...
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-title">No submissions yet</p>
              <p className="empty-state-desc">
                Submit work from your assigned tasks to track review feedback here.
              </p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Deliverable</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Supervisor Feedback</th>
                </tr>
              </thead>
              <tbody>
                {filteredSubmissions.map((sub) => {
                  const task = sub.task_id ? taskById.get(sub.task_id) : undefined
                  return (
                    <tr key={sub.id}>
                      <td>
                        <div className="cell-primary">
                          {task ? task.title : 'Assigned task'}
                        </div>
                        {sub.notes && (
                          <div className="cell-secondary">{sub.notes}</div>
                        )}
                      </td>
                      <td>
                        {sub.file_path ? (
                          isStorageDeliverable(sub.file_path) ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleOpenDeliverable(sub.file_path!)}
                            >
                              <DownloadIcon />
                              {formatDeliverableLabel(sub.file_path)}
                            </button>
                          ) : /^https?:\/\//i.test(sub.file_path) ? (
                            <a
                              href={sub.file_path}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--primary)' }}
                            >
                              {sub.file_path}
                            </a>
                          ) : (
                            <code>{sub.file_path}</code>
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        {sub.submitted_at
                          ? new Date(sub.submitted_at).toLocaleString([], {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })
                          : '—'}
                      </td>
                      <td>
                        <StatusBadge value={sub.graded ? 'graded' : 'pending'} />
                      </td>
                      <td style={{ maxWidth: 280 }}>
                        {sub.feedback || (
                          <span style={{ color: 'var(--text-muted)' }}>
                            Pending review
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {isSubmitOpen && (
        <InternSubmitModal
          intern={internProfile}
          tasks={tasks}
          initialTaskId={tasks[0]?.id ?? ''}
          onClose={() => setIsSubmitOpen(false)}
          onSubmitted={(msg) => setFeedback(msg)}
        />
      )}
    </div>
  )
}

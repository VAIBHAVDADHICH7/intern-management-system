import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircledIcon,
  ClockIcon,
  Cross2Icon,
  DownloadIcon,
  EnvelopeClosedIcon,
  FileTextIcon,
  MagnifyingGlassIcon,
  Pencil1Icon,
  PlusIcon,
  ReloadIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { downloadCsv } from '../lib/csv'
import {
  formatDeliverableLabel,
  getSubmissionDownloadUrl,
  isStorageDeliverable,
  uploadSubmissionFile,
} from '../lib/storage'
import {
  createSubmissionSchema,
  gradeSubmissionSchema,
} from '../lib/validation'
import type { Intern, Submission, Task } from '../types/database'
import { StatusBadge } from '../components/StatusBadge'
import { AlertBanner } from '../components/AlertBanner'

export default function SubmissionsPage() {
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending' | 'graded'>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [feedback, setFeedback] = useState<{
    variant: 'error' | 'success'
    text: string
  } | null>(null)

  const [reviewing, setReviewing] = useState<Submission | null>(null)
  const [reviewGraded, setReviewGraded] = useState(true)
  const [reviewNotes, setReviewNotes] = useState('')

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [newInternId, setNewInternId] = useState('')
  const [newTaskId, setNewTaskId] = useState('')
  const [newFilePath, setNewFilePath] = useState('')
  const [newFile, setNewFile] = useState<File | null>(null)

  const submissionsQuery = useQuery({
    queryKey: ['submissions'],
    queryFn: async () => {
      const { data, error } = await supabase.from('submissions').select('*')
      if (error) throw error
      return (data ?? []) as Submission[]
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

  const tasksQuery = useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select('*')
      if (error) throw error
      return (data ?? []) as Task[]
    },
  })

  const interns = useMemo(
    () => internsQuery.data ?? [],
    [internsQuery.data]
  )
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

  const gradeMutation = useMutation({
    mutationFn: async (payload: {
      submission: Submission
      graded: boolean
      feedback: string
    }) => {
      const { error } = await supabase
        .from('submissions')
        .update({
          graded: payload.graded,
          feedback: payload.feedback || null,
        })
        .eq('id', payload.submission.id)
      if (error) throw error

      const intern = payload.submission.intern_id
        ? internById.get(payload.submission.intern_id)
        : undefined
      if (payload.graded && intern) {
        try {
          await supabase.functions.invoke('send-grade-notification-email', {
            body: {
              internEmail: intern.email,
              internName: intern.name,
              grade: 'Reviewed',
              feedback: payload.feedback,
            },
          })
        } catch (err) {
          console.warn('Grade notification email skipped:', err)
        }
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['submissions'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-submissions'] })
      setReviewing(null)
      setFeedback({ variant: 'success', text: 'Submission review saved.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to update submission.',
      })
    },
  })

  const bulkGradeMutation = useMutation({
    mutationFn: async (payload: { ids: string[]; graded: boolean }) => {
      const { error } = await supabase
        .from('submissions')
        .update({ graded: payload.graded })
        .in('id', payload.ids)
      if (error) throw error
    },
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['submissions'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-submissions'] })
      setSelectedIds([])
      setFeedback({
        variant: 'success',
        text: `Updated ${vars.ids.length} submission(s) to ${
          vars.graded ? 'graded' : 'pending'
        }.`,
      })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Bulk submission update failed.',
      })
    },
  })

  const reminderMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const targetSubs = submissions.filter((s) => ids.includes(s.id))
      const recipients = new Map<string, Intern>()
      for (const sub of targetSubs) {
        if (!sub.intern_id) continue
        const intern = internById.get(sub.intern_id)
        if (intern) recipients.set(intern.id, intern)
      }

      for (const intern of recipients.values()) {
        const { error } = await supabase.functions.invoke(
          'send-submission-reminder-email',
          {
            body: { internEmail: intern.email, internName: intern.name },
          }
        )
        if (error) throw error
      }
      return recipients.size
    },
    onSuccess: (count) => {
      setFeedback({
        variant: 'success',
        text: `Queued reminder email(s) for ${count} intern(s).`,
      })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not send reminder emails (Edge Functions may not be deployed yet).',
      })
    },
  })

  const createMutation = useMutation({
    mutationFn: async (payload: {
      intern_id: string
      task_id: string
      file_path: string
      file: File | null
    }) => {
      let resolvedPath = payload.file_path
      if (payload.file) {
        resolvedPath = await uploadSubmissionFile(payload.file)
      }

      const { error } = await supabase.from('submissions').insert([
        {
          intern_id: payload.intern_id,
          task_id: payload.task_id,
          file_path: resolvedPath,
          graded: false,
        },
      ])
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['submissions'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-submissions'] })
      setIsCreateOpen(false)
      setNewInternId('')
      setNewTaskId('')
      setNewFilePath('')
      setNewFile(null)
      setFeedback({ variant: 'success', text: 'Submission logged.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to create submission.',
      })
    },
  })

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
      const internName = sub.intern_id
        ? internById.get(sub.intern_id)?.name ?? ''
        : ''
      const taskTitle = sub.task_id ? taskById.get(sub.task_id)?.title ?? '' : ''
      const matchesSearch =
        !needle ||
        internName.toLowerCase().includes(needle) ||
        taskTitle.toLowerCase().includes(needle) ||
        (sub.file_path ?? '').toLowerCase().includes(needle)
      return matchesFilter && matchesSearch
    })
  }, [submissions, filter, search, internById, taskById])

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const allFilteredSelected =
    filteredSubmissions.length > 0 &&
    filteredSubmissions.every((sub) => selectedSet.has(sub.id))

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredSubmissions.map((sub) => sub.id))
    }
  }

  const toggleRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleExportCsv = () => {
    downloadCsv(
      'submissions-export.csv',
      ['id', 'intern_name', 'task_title', 'file_path', 'submitted_at', 'graded', 'feedback'],
      filteredSubmissions.map((sub) => [
        sub.id,
        sub.intern_id ? internById.get(sub.intern_id)?.name ?? '' : '',
        sub.task_id ? taskById.get(sub.task_id)?.title ?? '' : '',
        sub.file_path,
        sub.submitted_at,
        sub.graded,
        sub.feedback,
      ])
    )
  }

  const openReviewModal = (submission: Submission) => {
    setFeedback(null)
    setReviewing(submission)
    setReviewGraded(true)
    setReviewNotes(submission.feedback ?? '')
  }

  const handleSaveReview = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!reviewing) return

    const parsed = gradeSubmissionSchema.safeParse({
      graded: reviewGraded,
      feedback: reviewNotes,
    })
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid feedback.',
      })
      return
    }

    gradeMutation.mutate({
      submission: reviewing,
      graded: parsed.data.graded,
      feedback: parsed.data.feedback,
    })
  }

  const handleOpenDeliverable = async (filePath: string) => {
    try {
      const url = await getSubmissionDownloadUrl(filePath)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Unable to open stored file.',
      })
    }
  }

  const handleCreateSubmission = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const effectivePath = newFilePath.trim() || (newFile ? newFile.name : '')
    const parsed = createSubmissionSchema.safeParse({
      intern_id: newInternId,
      task_id: newTaskId,
      file_path: effectivePath,
    })
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid submission details.',
      })
      return
    }
    createMutation.mutate({ ...parsed.data, file: newFile })
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Submissions</h1>
          <p className="page-description">
            Review intern deliverables, grade in bulk, send reminders, and export reports
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportCsv}
            disabled={filteredSubmissions.length === 0}
          >
            <DownloadIcon />
            Export CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFeedback(null)
              setIsCreateOpen(true)
            }}
          >
            <PlusIcon />
            Log Submission
          </button>
        </div>
      </div>

      {feedback && (
        <AlertBanner variant={feedback.variant}>{feedback.text}</AlertBanner>
      )}

      {submissionsQuery.error && (
        <AlertBanner variant="warning">
          Could not load submissions:{' '}
          {submissionsQuery.error instanceof Error
            ? submissionsQuery.error.message
            : 'Please verify the submissions table exists.'}
        </AlertBanner>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total Submissions</span>
            <span className="stat-icon">
              <FileTextIcon />
            </span>
          </div>
          <div className="stat-value">{counts.total}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Pending Review</span>
            <span className="stat-icon">
              <ClockIcon />
            </span>
          </div>
          <div className="stat-value">{counts.pending}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Graded</span>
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
              Submission Queue ({filteredSubmissions.length})
            </h2>
            <p className="card-subtitle">
              Select rows for batch grading or click Review for detailed feedback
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
                placeholder="Search intern, task, or file..."
                className="input search-input"
                aria-label="Search submissions"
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

        {selectedIds.length > 0 && (
          <div className="bulk-bar">
            <span className="bulk-bar-count">
              {selectedIds.length} selected
            </span>
            <div className="bulk-bar-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={bulkGradeMutation.isPending}
                onClick={() =>
                  bulkGradeMutation.mutate({ ids: selectedIds, graded: true })
                }
              >
                Mark Graded
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={bulkGradeMutation.isPending}
                onClick={() =>
                  bulkGradeMutation.mutate({ ids: selectedIds, graded: false })
                }
              >
                Mark Pending
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={reminderMutation.isPending}
                onClick={() => reminderMutation.mutate(selectedIds)}
              >
                <EnvelopeClosedIcon />
                Send Reminder
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        <div className="table-wrap">
          {submissionsQuery.isLoading ? (
            <div className="empty-state">
              <ReloadIcon className="spin" /> Loading submissions...
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-title">No submissions found</p>
              <p className="empty-state-desc">
                Log a submission or adjust your filter to view records.
              </p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th className="checkbox-cell">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all submissions"
                    />
                  </th>
                  <th>Intern</th>
                  <th>Task</th>
                  <th>Artifact / Path</th>
                  <th>Status</th>
                  <th>Feedback</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSubmissions.map((submission) => {
                  const intern = submission.intern_id
                    ? internById.get(submission.intern_id)
                    : undefined
                  const task = submission.task_id
                    ? taskById.get(submission.task_id)
                    : undefined
                  return (
                    <tr key={submission.id}>
                      <td className="checkbox-cell">
                        <input
                          type="checkbox"
                          checked={selectedSet.has(submission.id)}
                          onChange={() => toggleRow(submission.id)}
                          aria-label={`Select submission by ${intern?.name ?? 'intern'}`}
                        />
                      </td>
                      <td>
                        <div className="cell-primary">
                          {intern ? intern.name : 'Unknown intern'}
                        </div>
                        {intern && (
                          <div className="cell-secondary">{intern.email}</div>
                        )}
                      </td>
                      <td>{task ? task.title : '—'}</td>
                      <td>
                        {submission.file_path ? (
                          isStorageDeliverable(submission.file_path) ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleOpenDeliverable(submission.file_path!)}
                            >
                              <DownloadIcon />
                              {formatDeliverableLabel(submission.file_path)}
                            </button>
                          ) : /^https?:\/\//i.test(submission.file_path) ? (
                            <a
                              href={submission.file_path}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--primary)' }}
                            >
                              {submission.file_path}
                            </a>
                          ) : (
                            <code>{submission.file_path}</code>
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <StatusBadge
                          value={submission.graded ? 'graded' : 'pending'}
                        />
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        {submission.feedback || (
                          <span style={{ color: 'var(--text-muted)' }}>No feedback yet</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => openReviewModal(submission)}
                          className="btn btn-secondary btn-sm"
                        >
                          <Pencil1Icon />
                          Review
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {reviewing && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-submission-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <h3 id="review-submission-title" className="card-title">
                Review Submission
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setReviewing(null)}
                aria-label="Close modal"
              >
                <Cross2Icon />
              </button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleSaveReview} className="form-stack" noValidate>
                <div className="form-field">
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={reviewGraded}
                      onChange={(e) => setReviewGraded(e.target.checked)}
                    />
                    Mark submission as graded
                  </label>
                </div>

                <div className="form-field">
                  <label htmlFor="review-feedback" className="form-label">
                    Reviewer Feedback
                  </label>
                  <textarea
                    id="review-feedback"
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Share constructive feedback for the intern..."
                    className="textarea"
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setReviewing(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={gradeMutation.isPending}
                    className="btn btn-primary"
                  >
                    {gradeMutation.isPending ? 'Saving...' : 'Save Review'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {isCreateOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-submission-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <h3 id="create-submission-title" className="card-title">
                Log Submission
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Close modal"
              >
                <Cross2Icon />
              </button>
            </div>
            <div className="modal-body">
              <form
                onSubmit={handleCreateSubmission}
                className="form-stack"
                noValidate
              >
                <div className="form-field">
                  <label htmlFor="sub-intern" className="form-label">
                    Intern
                  </label>
                  <select
                    id="sub-intern"
                    value={newInternId}
                    onChange={(e) => setNewInternId(e.target.value)}
                    className="select"
                    required
                  >
                    <option value="">Select intern...</option>
                    {interns.map((intern) => (
                      <option key={intern.id} value={intern.id}>
                        {intern.name} ({intern.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="sub-task" className="form-label">
                    Task
                  </label>
                  <select
                    id="sub-task"
                    value={newTaskId}
                    onChange={(e) => setNewTaskId(e.target.value)}
                    className="select"
                    required
                  >
                    <option value="">Select task...</option>
                    {tasks.map((task) => (
                      <option key={task.id} value={task.id}>
                        {task.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="sub-file-path" className="form-label">
                    Submission Path or URL
                  </label>
                  <input
                    id="sub-file-path"
                    value={newFilePath}
                    onChange={(e) => setNewFilePath(e.target.value)}
                    placeholder="submissions/week-1-report.pdf or upload below"
                    className="input"
                    required={!newFile}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="sub-file-upload" className="form-label">
                    Or Upload File to Supabase Storage (max 10 MB)
                  </label>
                  <input
                    id="sub-file-upload"
                    type="file"
                    className="input"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null
                      setNewFile(file)
                      if (file && !newFilePath.trim()) {
                        setNewFilePath(file.name)
                      }
                    }}
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setIsCreateOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="btn btn-primary"
                  >
                    {createMutation.isPending ? 'Saving...' : 'Create Submission'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

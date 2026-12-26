import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Cross2Icon, ReloadIcon, UploadIcon } from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { uploadSubmissionFile } from '../lib/storage'
import { internSubmitSchema } from '../lib/validation'
import type { Intern, Task } from '../types/database'
import { AlertBanner } from './AlertBanner'

interface InternSubmitModalProps {
  intern: Intern
  tasks: Task[]
  initialTaskId?: string
  onClose: () => void
  onSubmitted?: (message: string) => void
}

export function InternSubmitModal({
  intern,
  tasks,
  initialTaskId = '',
  onClose,
  onSubmitted,
}: InternSubmitModalProps) {
  const queryClient = useQueryClient()
  const [taskId, setTaskId] = useState(initialTaskId)
  const [filePath, setFilePath] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [notes, setNotes] = useState('')
  const [markCompleted, setMarkCompleted] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const submitMutation = useMutation({
    mutationFn: async (payload: {
      task_id: string
      file_path: string
      file: File | null
      notes: string | null
    }) => {
      let resolvedPath = payload.file_path
      if (payload.file) {
        resolvedPath = await uploadSubmissionFile(payload.file)
      }

      const { error: insertError } = await supabase.from('submissions').insert([
        {
          intern_id: intern.id,
          task_id: payload.task_id,
          file_path: resolvedPath,
          notes: payload.notes,
          graded: false,
          feedback: null,
        },
      ])
      if (insertError) throw insertError

      if (markCompleted) {
        const { error: updateError } = await supabase
          .from('tasks')
          .update({ status: 'completed' })
          .eq('id', payload.task_id)
        if (updateError) {
          console.warn('Task status update after submit skipped:', updateError)
        }
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['intern-submissions'] })
      void queryClient.invalidateQueries({ queryKey: ['intern-tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['submissions'] })
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-submissions'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] })
      onSubmitted?.('Deliverable submitted for supervisor review.')
      onClose()
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to submit deliverable.'
      )
    },
  })

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)

    const effectivePath = filePath.trim() || (selectedFile ? selectedFile.name : '')
    const parsed = internSubmitSchema.safeParse({
      task_id: taskId,
      file_path: effectivePath,
      notes: notes || undefined,
    })
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid submission details.')
      return
    }

    submitMutation.mutate({
      task_id: parsed.data.task_id,
      file_path: parsed.data.file_path,
      file: selectedFile,
      notes: parsed.data.notes || null,
    })
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intern-submit-title"
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h3 id="intern-submit-title" className="card-title">
              Submit Task Deliverable
            </h3>
            <p className="card-subtitle">
              Attach a link, PR URL, or file reference for review
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close submission modal"
          >
            <Cross2Icon />
          </button>
        </div>

        <div className="modal-body">
          {errorMsg && <AlertBanner variant="error">{errorMsg}</AlertBanner>}

          <form onSubmit={handleSubmit} className="form-stack" noValidate>
            <div className="form-field">
              <label htmlFor="intern-sub-task" className="form-label">
                Assigned Task
              </label>
              <select
                id="intern-sub-task"
                className="select"
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                required
              >
                <option value="">Select a task...</option>
                {tasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title} ({task.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="intern-sub-path" className="form-label">
                Deliverable Link or File Path
              </label>
              <input
                id="intern-sub-path"
                className="input"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                placeholder="https://github.com/.../pull/12 or upload a file below"
                required={!selectedFile}
              />
            </div>

            <div className="form-field">
              <label htmlFor="intern-sub-file" className="form-label">
                Or Upload File to Supabase Storage (max 10 MB)
              </label>
              <input
                id="intern-sub-file"
                type="file"
                className="input"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  setSelectedFile(file)
                  if (file && !filePath.trim()) {
                    setFilePath(file.name)
                  }
                }}
              />
            </div>

            <div className="form-field">
              <label htmlFor="intern-sub-notes" className="form-label">
                Summary Notes (optional)
              </label>
              <textarea
                id="intern-sub-notes"
                className="textarea"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share testing details, blockers, or context for your reviewer..."
              />
            </div>

            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
              />
              <span>Mark this task as completed upon submission</span>
            </label>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={submitMutation.isPending}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitMutation.isPending || tasks.length === 0}
              >
                {submitMutation.isPending ? (
                  <>
                    <ReloadIcon className="spin" /> Submitting...
                  </>
                ) : (
                  <>
                    <UploadIcon /> Submit Work
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

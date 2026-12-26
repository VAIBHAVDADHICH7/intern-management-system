import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  CheckCircledIcon,
  Cross2Icon,
  DownloadIcon,
  ExclamationTriangleIcon,
  ReloadIcon,
  TableIcon,
  UploadIcon,
} from '@radix-ui/react-icons'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { downloadCsv, parseCsvOrTsv } from '../lib/csv'
import { internSchema, taskSchema } from '../lib/validation'
import type { Intern, InternStatus, TaskStatus } from '../types/database'
import { AlertBanner } from './AlertBanner'
import { StatusBadge } from './StatusBadge'

export type BulkImportEntity = 'interns' | 'tasks'

interface BulkImportModalProps {
  entity: BulkImportEntity
  existingInterns: Intern[]
  onClose: () => void
  onImported?: (summary: string) => void
}

interface ValidatedInternRow {
  rowNumber: number
  kind: 'interns'
  valid: boolean
  isDuplicate: boolean
  reason?: string
  data: {
    name: string
    email: string
    status: InternStatus
    hire_date: string | null
  }
}

interface ValidatedTaskRow {
  rowNumber: number
  kind: 'tasks'
  valid: boolean
  reason?: string
  assigneeLabel: string
  data: {
    title: string
    description: string | null
    assigned_to: string | null
    due_date: string | null
    status: TaskStatus
  }
}

type ValidatedRow = ValidatedInternRow | ValidatedTaskRow

const INTERN_SAMPLE_CSV = [
  'name,email,status,hire_date',
  'Maya Patel,maya.patel@company.com,active,2026-12-01',
  'Jordan Kim,jordan.kim@company.com,active,2026-12-08',
  'Samira Chen,samira.chen@company.com,graduated,2026-09-15',
].join('\n')

const TASK_SAMPLE_CSV = [
  'title,description,assignee_email,due_date,status',
  'Set up local repository,Clone repo and run initial tests,maya.patel@company.com,2026-12-28,open',
  'API endpoint audit,Document authentication headers and response codes,jordan.kim@company.com,2026-12-30,in-progress',
].join('\n')

function pickField(record: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== '') {
      return record[key]
    }
  }
  return ''
}

function normalizeInternStatus(raw: string): InternStatus | null {
  const val = raw.trim().toLowerCase()
  if (!val) return 'active'
  if (val === 'active' || val === 'graduated' || val === 'inactive') {
    return val
  }
  return null
}

function normalizeTaskStatus(raw: string): TaskStatus | null {
  const val = raw.trim().toLowerCase().replace(/\s+/g, '-')
  if (!val) return 'open'
  if (val === 'open' || val === 'in-progress' || val === 'completed') {
    return val
  }
  return null
}

export function BulkImportModal({
  entity,
  existingInterns,
  onClose,
  onImported,
}: BulkImportModalProps) {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [rawText, setRawText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [skipDuplicates, setSkipDuplicates] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const existingEmailSet = useMemo(
    () => new Set(existingInterns.map((i) => i.email.trim().toLowerCase())),
    [existingInterns]
  )

  const internByEmail = useMemo(
    () =>
      new Map(
        existingInterns.map((i) => [i.email.trim().toLowerCase(), i])
      ),
    [existingInterns]
  )

  const parsedRows = useMemo<ValidatedRow[]>(() => {
    const { rows } = parseCsvOrTsv(rawText)
    if (rows.length === 0) return []

    if (entity === 'interns') {
      const seenInBatch = new Set<string>()
      return rows.map((record, index): ValidatedInternRow => {
        const name = pickField(record, ['name', 'full_name', 'intern_name'])
        const email = pickField(record, ['email', 'email_address', 'intern_email'])
        const rawStatus = pickField(record, ['status'])
        const hireDate = pickField(record, ['hire_date', 'start_date', 'joined_at'])

        const normalizedStatus = normalizeInternStatus(rawStatus)
        if (!normalizedStatus) {
          return {
            rowNumber: index + 2,
            kind: 'interns',
            valid: false,
            isDuplicate: false,
            reason: `Invalid status "${rawStatus}" (use active, graduated, or inactive)`,
            data: {
              name,
              email,
              status: 'active',
              hire_date: hireDate || null,
            },
          }
        }

        const parsed = internSchema.safeParse({
          name,
          email,
          status: normalizedStatus,
          hire_date: hireDate || undefined,
        })

        if (!parsed.success) {
          return {
            rowNumber: index + 2,
            kind: 'interns',
            valid: false,
            isDuplicate: false,
            reason: parsed.error.issues[0]?.message ?? 'Invalid row',
            data: {
              name,
              email,
              status: normalizedStatus,
              hire_date: hireDate || null,
            },
          }
        }

        const lowerEmail = parsed.data.email.toLowerCase()
        const isDuplicate =
          existingEmailSet.has(lowerEmail) || seenInBatch.has(lowerEmail)
        seenInBatch.add(lowerEmail)

        return {
          rowNumber: index + 2,
          kind: 'interns',
          valid: !(skipDuplicates && isDuplicate),
          isDuplicate,
          reason:
            skipDuplicates && isDuplicate
              ? 'Duplicate email (will skip)'
              : isDuplicate
                ? 'Already exists in directory'
                : undefined,
          data: {
            name: parsed.data.name,
            email: lowerEmail,
            status: parsed.data.status,
            hire_date: parsed.data.hire_date || null,
          },
        }
      })
    }

    return rows.map((record, index): ValidatedTaskRow => {
      const title = pickField(record, ['title', 'task', 'task_title'])
      const description = pickField(record, ['description', 'details', 'notes'])
      const assigneeEmail = pickField(record, [
        'assignee_email',
        'intern_email',
        'email',
        'assigned_to',
      ]).toLowerCase()
      const dueDate = pickField(record, ['due_date', 'deadline'])
      const rawStatus = pickField(record, ['status'])

      const normalizedStatus = normalizeTaskStatus(rawStatus)
      if (!normalizedStatus) {
        return {
          rowNumber: index + 2,
          kind: 'tasks',
          valid: false,
          reason: `Invalid status "${rawStatus}" (use open, in-progress, or completed)`,
          assigneeLabel: assigneeEmail || 'Unassigned',
          data: {
            title,
            description: description || null,
            assigned_to: null,
            due_date: dueDate || null,
            status: 'open',
          },
        }
      }

      const matchedIntern = assigneeEmail
        ? internByEmail.get(assigneeEmail)
        : undefined

      const parsed = taskSchema.safeParse({
        title,
        description: description || undefined,
        assigned_to: matchedIntern?.id,
        due_date: dueDate || undefined,
      })

      if (!parsed.success) {
        return {
          rowNumber: index + 2,
          kind: 'tasks',
          valid: false,
          reason: parsed.error.issues[0]?.message ?? 'Invalid row',
          assigneeLabel: matchedIntern
            ? matchedIntern.name
            : assigneeEmail || 'Unassigned',
          data: {
            title,
            description: description || null,
            assigned_to: matchedIntern?.id ?? null,
            due_date: dueDate || null,
            status: normalizedStatus,
          },
        }
      }

      return {
        rowNumber: index + 2,
        kind: 'tasks',
        valid: true,
        reason:
          assigneeEmail && !matchedIntern
            ? `No intern found for ${assigneeEmail}; importing unassigned`
            : undefined,
        assigneeLabel: matchedIntern
          ? matchedIntern.name
          : 'Unassigned',
        data: {
          title: parsed.data.title,
          description: parsed.data.description || null,
          assigned_to: matchedIntern?.id ?? null,
          due_date: parsed.data.due_date || null,
          status: normalizedStatus,
        },
      }
    })
  }, [rawText, entity, existingEmailSet, internByEmail, skipDuplicates])

  const readyRows = useMemo(
    () => parsedRows.filter((row) => row.valid),
    [parsedRows]
  )
  const skippedRows = useMemo(
    () => parsedRows.filter((row) => !row.valid),
    [parsedRows]
  )

  const readFileText = async (file: File) => {
    setErrorMsg(null)
    setFileName(file.name)
    const content = await file.text()
    setRawText(content)
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) void readFileText(file)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void readFileText(file)
  }

  const handleDownloadSample = () => {
    if (entity === 'interns') {
      downloadCsv(
        'sample-interns-import.csv',
        ['name', 'email', 'status', 'hire_date'],
        [
          ['Maya Patel', 'maya.patel@company.com', 'active', '2026-12-01'],
          ['Jordan Kim', 'jordan.kim@company.com', 'active', '2026-12-08'],
          ['Samira Chen', 'samira.chen@company.com', 'graduated', '2026-09-15'],
        ]
      )
    } else {
      downloadCsv(
        'sample-tasks-import.csv',
        ['title', 'description', 'assignee_email', 'due_date', 'status'],
        [
          [
            'Set up local repository',
            'Clone repo and run initial tests',
            'maya.patel@company.com',
            '2026-12-28',
            'open',
          ],
          [
            'API endpoint audit',
            'Document authentication headers and response codes',
            'jordan.kim@company.com',
            '2026-12-30',
            'in-progress',
          ],
        ]
      )
    }
  }

  const handleImport = async () => {
    if (readyRows.length === 0) return
    setErrorMsg(null)
    setIsSubmitting(true)

    try {
      const BATCH_SIZE = 100
      if (entity === 'interns') {
        const payload = readyRows
          .filter((r): r is ValidatedInternRow => r.kind === 'interns')
          .map((r) => r.data)

        for (let i = 0; i < payload.length; i += BATCH_SIZE) {
          const chunk = payload.slice(i, i + BATCH_SIZE)
          const { error } = await supabase.from('interns').insert(chunk)
          if (error) throw error
        }

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['interns'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard-interns'] }),
        ])
      } else {
        const payload = readyRows
          .filter((r): r is ValidatedTaskRow => r.kind === 'tasks')
          .map((r) => r.data)

        for (let i = 0; i < payload.length; i += BATCH_SIZE) {
          const chunk = payload.slice(i, i + BATCH_SIZE)
          const { error } = await supabase.from('tasks').insert(chunk)
          if (error) throw error
        }

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['tasks'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] }),
        ])
      }

      const summary = `Imported ${readyRows.length} ${
        entity === 'interns' ? 'intern' : 'task'
      }${readyRows.length === 1 ? '' : 's'}${
        skippedRows.length > 0 ? ` (${skippedRows.length} skipped)` : ''
      }.`

      onImported?.(summary)
      onClose()
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Bulk import failed. Check database permissions and schema.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="stat-icon">
              <TableIcon />
            </span>
            <div>
              <h3 id="bulk-import-title" className="card-title">
                Bulk Import {entity === 'interns' ? 'Interns' : 'Tasks'}
              </h3>
              <p className="card-subtitle">
                Upload a CSV file or paste rows directly from Excel / Google Sheets
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close bulk import modal"
          >
            <Cross2Icon />
          </button>
        </div>

        <div className="modal-body" style={{ maxHeight: '78vh', overflowY: 'auto' }}>
          {errorMsg && <AlertBanner variant="error">{errorMsg}</AlertBanner>}

          <div className="import-actions-bar">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDownloadSample}
            >
              <DownloadIcon />
              Download Sample CSV
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                setRawText(
                  entity === 'interns' ? INTERN_SAMPLE_CSV : TASK_SAMPLE_CSV
                )
              }
            >
              Load Sample Data
            </button>

            {entity === 'interns' && (
              <label className="checkbox-inline" style={{ marginLeft: 'auto' }}>
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                />
                <span>Skip duplicate emails</span>
              </label>
            )}
          </div>

          <div
            className={`dropzone ${isDragging ? 'is-dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                fileInputRef.current?.click()
              }
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              onChange={handleFileChange}
              hidden
            />
            <UploadIcon width={20} height={20} style={{ color: 'var(--primary)' }} />
            <div className="dropzone-title">
              {fileName ? `Loaded: ${fileName}` : 'Drop a CSV file here or click to browse'}
            </div>
            <div className="dropzone-hint">
              {entity === 'interns'
                ? 'Expected columns: name, email, status (optional), hire_date (optional)'
                : 'Expected columns: title, description (optional), assignee_email (optional), due_date (optional), status (optional)'}
            </div>
          </div>

          <div className="form-field" style={{ marginTop: 14 }}>
            <label htmlFor="bulk-paste-input" className="form-label">
              Or paste CSV / spreadsheet rows
            </label>
            <textarea
              id="bulk-paste-input"
              className="textarea"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, minHeight: 105 }}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                entity === 'interns' ? INTERN_SAMPLE_CSV : TASK_SAMPLE_CSV
              }
            />
          </div>

          {parsedRows.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div className="preview-summary">
                <span className="badge badge-success">
                  <CheckCircledIcon /> {readyRows.length} ready to import
                </span>
                {skippedRows.length > 0 && (
                  <span className="badge badge-warning">
                    <ExclamationTriangleIcon /> {skippedRows.length} skipped / invalid
                  </span>
                )}
              </div>

              <div className="table-wrap preview-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      {entity === 'interns' ? (
                        <>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Status</th>
                        </>
                      ) : (
                        <>
                          <th>Title</th>
                          <th>Assignee</th>
                          <th>Status</th>
                        </>
                      )}
                      <th>Validation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.slice(0, 50).map((row) => (
                      <tr key={row.rowNumber}>
                        <td>#{row.rowNumber}</td>
                        {row.kind === 'interns' ? (
                          <>
                            <td className="cell-primary">{row.data.name || '—'}</td>
                            <td>{row.data.email || '—'}</td>
                            <td>
                              <StatusBadge value={row.data.status} />
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="cell-primary">{row.data.title || '—'}</td>
                            <td>{row.assigneeLabel}</td>
                            <td>
                              <StatusBadge value={row.data.status} />
                            </td>
                          </>
                        )}
                        <td>
                          {row.valid ? (
                            <span style={{ color: 'var(--success-text)', fontSize: 12.5 }}>
                              {row.reason || 'Valid'}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--danger-text)', fontSize: 12.5 }}>
                              {row.reason}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedRows.length > 50 && (
                <p className="cell-secondary" style={{ marginTop: 6 }}>
                  Showing first 50 of {parsedRows.length} parsed rows.
                </p>
              )}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={readyRows.length === 0 || isSubmitting}
              onClick={() => void handleImport()}
            >
              {isSubmitting ? (
                <>
                  <ReloadIcon className="spin" /> Importing...
                </>
              ) : (
                <>
                  <UploadIcon /> Import {readyRows.length} Row
                  {readyRows.length === 1 ? '' : 's'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

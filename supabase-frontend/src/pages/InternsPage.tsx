import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Cross2Icon,
  DownloadIcon,
  MagnifyingGlassIcon,
  Pencil1Icon,
  PlusIcon,
  ReloadIcon,
  TrashIcon,
  UploadIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { downloadCsv } from '../lib/csv'
import { internSchema } from '../lib/validation'
import type { Intern, InternStatus, SupervisorRecord } from '../types/database'
import { StatusBadge } from '../components/StatusBadge'
import { AlertBanner } from '../components/AlertBanner'
import { BulkImportModal } from '../components/BulkImportModal'
import { SupervisorAccessPanel } from '../components/SupervisorAccessPanel'

interface InternsPageProps {
  currentUserEmail?: string | null
}

export default function InternsPage({ currentUserEmail = null }: InternsPageProps) {
  const queryClient = useQueryClient()

  const [tab, setTab] = useState<'roster' | 'access'>('roster')

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<InternStatus>('active')
  const [hireDate, setHireDate] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | InternStatus>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'error' | 'success' | 'warning'
    text: string
  } | null>(null)

  const [editingIntern, setEditingIntern] = useState<Intern | null>(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editStatus, setEditStatus] = useState<InternStatus>('active')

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

  const allInterns = useMemo(() => internsQuery.data ?? [], [internsQuery.data])

  const supervisorsQuery = useQuery({
    queryKey: ['supervisors'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supervisors').select('email')
      if (error) return [] as SupervisorRecord[]
      return (data ?? []) as SupervisorRecord[]
    },
  })

  const supervisorEmailSet = useMemo(
    () =>
      new Set(
        (supervisorsQuery.data ?? []).map((s) => s.email.trim().toLowerCase())
      ),
    [supervisorsQuery.data]
  )

  const createMutation = useMutation({
    mutationFn: async (payload: {
      name: string
      email: string
      status: InternStatus
      hire_date: string | null
    }) => {
      const { error } = await supabase.from('interns').insert([payload])
      if (error) throw error

      try {
        await supabase.functions.invoke('send-welcome-email', {
          body: {
            internEmail: payload.email,
            internName: payload.name,
            template: 'welcome',
          },
        })
      } catch (err) {
        console.warn('Welcome email notification skipped:', err)
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['interns'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-interns'] })
      setName('')
      setEmail('')
      setStatus('active')
      setHireDate('')
      setFeedback({ variant: 'success', text: 'Intern added successfully.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to add intern.',
      })
    },
  })

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      id: string
      name: string
      email: string
      status: InternStatus
    }) => {
      const { error } = await supabase
        .from('interns')
        .update({
          name: payload.name,
          email: payload.email,
          status: payload.status,
        })
        .eq('id', payload.id)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['interns'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-interns'] })
      setEditingIntern(null)
      setFeedback({ variant: 'success', text: 'Intern updated successfully.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to update intern.',
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('interns').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['interns'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-interns'] })
      setFeedback({ variant: 'success', text: 'Intern removed.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete intern.',
      })
    },
  })

  const bulkStatusMutation = useMutation({
    mutationFn: async (payload: { ids: string[]; status: InternStatus }) => {
      const { error } = await supabase
        .from('interns')
        .update({ status: payload.status })
        .in('id', payload.ids)
      if (error) throw error
    },
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['interns'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-interns'] })
      setSelectedIds([])
      setFeedback({
        variant: 'success',
        text: `Updated ${vars.ids.length} intern(s) to "${vars.status}".`,
      })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Bulk status update failed.',
      })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.from('interns').delete().in('id', ids)
      if (error) throw error
    },
    onSuccess: (_, ids) => {
      void queryClient.invalidateQueries({ queryKey: ['interns'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-interns'] })
      setSelectedIds([])
      setFeedback({
        variant: 'success',
        text: `Removed ${ids.length} selected intern(s).`,
      })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Bulk delete failed.',
      })
    },
  })

  const handleCreate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)

    const parsed = internSchema.safeParse({
      name,
      email,
      status,
      hire_date: hireDate || undefined,
    })
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid intern details.',
      })
      return
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase()
    if (supervisorEmailSet.has(normalizedEmail)) {
      setFeedback({
        variant: 'error',
        text: `${normalizedEmail} is an authorized Supervisor email and cannot be added as an Intern.`,
      })
      return
    }

    createMutation.mutate({
      name: parsed.data.name,
      email: normalizedEmail,
      status: parsed.data.status,
      hire_date: parsed.data.hire_date || null,
    })
  }

  const openEditModal = (intern: Intern) => {
    setFeedback(null)
    setEditingIntern(intern)
    setEditName(intern.name)
    setEditEmail(intern.email)
    const normalized =
      intern.status === 'graduated' || intern.status === 'inactive'
        ? intern.status
        : 'active'
    setEditStatus(normalized)
  }

  const handleUpdate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingIntern) return

    const parsed = internSchema.safeParse({
      name: editName,
      email: editEmail,
      status: editStatus,
    })
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid intern details.',
      })
      return
    }

    updateMutation.mutate({
      id: editingIntern.id,
      name: parsed.data.name,
      email: parsed.data.email.trim().toLowerCase(),
      status: parsed.data.status,
    })
  }

  const handleDelete = (intern: Intern) => {
    if (!window.confirm(`Remove ${intern.name} from the directory?`)) return
    setFeedback(null)
    deleteMutation.mutate(intern.id)
  }

  const filteredInterns = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return allInterns.filter((intern) => {
      const matchesStatus =
        statusFilter === 'all' || intern.status === statusFilter
      const matchesSearch =
        !needle ||
        intern.name.toLowerCase().includes(needle) ||
        intern.email.toLowerCase().includes(needle)
      return matchesStatus && matchesSearch
    })
  }, [allInterns, search, statusFilter])

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const allFilteredSelected =
    filteredInterns.length > 0 &&
    filteredInterns.every((intern) => selectedSet.has(intern.id))

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredInterns.map((intern) => intern.id))
    }
  }

  const toggleRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleExportCsv = () => {
    downloadCsv(
      'interns-export.csv',
      ['id', 'name', 'email', 'status', 'hire_date'],
      filteredInterns.map((i) => [i.id, i.name, i.email, i.status, i.hire_date])
    )
  }

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return
    if (
      !window.confirm(
        `Remove ${selectedIds.length} selected intern(s) permanently?`
      )
    ) {
      return
    }
    setFeedback(null)
    bulkDeleteMutation.mutate(selectedIds)
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Interns & Access</h1>
          <p className="page-description">
            Administer cohort roster, bulk import records, and configure supervisor vs. intern email rules
          </p>
        </div>

        <div className="header-actions">
          <div className="segmented" role="tablist" aria-label="Directory sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'roster'}
              onClick={() => setTab('roster')}
              className={`segmented-btn ${tab === 'roster' ? 'is-active' : ''}`}
            >
              Intern Roster
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'access'}
              onClick={() => setTab('access')}
              className={`segmented-btn ${tab === 'access' ? 'is-active' : ''}`}
            >
              Supervisor Emails & Rules
            </button>
          </div>
          {tab === 'roster' && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleExportCsv}
                disabled={filteredInterns.length === 0}
              >
                <DownloadIcon />
                Export CSV
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setFeedback(null)
                  setIsBulkImportOpen(true)
                }}
              >
                <UploadIcon />
                Bulk Import CSV
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'access' ? (
        <SupervisorAccessPanel
          currentUserEmail={currentUserEmail}
          existingInterns={allInterns}
        />
      ) : (
        <>

      {feedback && (
        <AlertBanner variant={feedback.variant}>{feedback.text}</AlertBanner>
      )}

      {internsQuery.error && (
        <AlertBanner variant="warning">
          Could not load interns:{' '}
          {internsQuery.error instanceof Error
            ? internsQuery.error.message
            : 'Please verify the interns table exists.'}
        </AlertBanner>
      )}

      <div className="two-col-layout">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Add New Intern</h2>
              <p className="card-subtitle">Creates a record and queues a welcome email</p>
            </div>
          </div>
          <div className="card-body">
            <form onSubmit={handleCreate} className="form-stack" noValidate>
              <div className="form-field">
                <label htmlFor="intern-name" className="form-label">
                  Full Name
                </label>
                <input
                  id="intern-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="input"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="intern-email" className="form-label">
                  Email Address
                </label>
                <input
                  id="intern-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@company.com"
                  className="input"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="intern-status" className="form-label">
                  Status
                </label>
                <select
                  id="intern-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as InternStatus)}
                  className="select"
                >
                  <option value="active">Active</option>
                  <option value="graduated">Graduated</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="intern-hire-date" className="form-label">
                  Start Date (optional)
                </label>
                <input
                  id="intern-hire-date"
                  type="date"
                  value={hireDate}
                  onChange={(e) => setHireDate(e.target.value)}
                  className="input"
                />
              </div>

              <button
                type="submit"
                disabled={createMutation.isPending}
                className="btn btn-primary btn-block"
              >
                {createMutation.isPending ? (
                  <ReloadIcon className="spin" />
                ) : (
                  <PlusIcon />
                )}
                {createMutation.isPending ? 'Adding Intern...' : 'Add Intern'}
              </button>
            </form>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Intern Directory ({filteredInterns.length})
              </h2>
              <p className="card-subtitle">
                Select multiple rows for bulk status changes or removal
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
                  placeholder="Search interns..."
                  className="input search-input"
                  aria-label="Search interns"
                />
              </div>

              <div className="segmented" role="group" aria-label="Filter by status">
                {(['all', 'active', 'graduated', 'inactive'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setStatusFilter(item)}
                    className={`segmented-btn ${statusFilter === item ? 'is-active' : ''}`}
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
                  disabled={bulkStatusMutation.isPending}
                  onClick={() =>
                    bulkStatusMutation.mutate({ ids: selectedIds, status: 'active' })
                  }
                >
                  Set Active
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={bulkStatusMutation.isPending}
                  onClick={() =>
                    bulkStatusMutation.mutate({
                      ids: selectedIds,
                      status: 'graduated',
                    })
                  }
                >
                  Set Graduated
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={bulkStatusMutation.isPending}
                  onClick={() =>
                    bulkStatusMutation.mutate({
                      ids: selectedIds,
                      status: 'inactive',
                    })
                  }
                >
                  Set Inactive
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm"
                  disabled={bulkDeleteMutation.isPending}
                  onClick={handleBulkDelete}
                >
                  <TrashIcon />
                  Delete Selected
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
            {internsQuery.isLoading ? (
              <div className="empty-state">
                <ReloadIcon className="spin" /> Loading interns...
              </div>
            ) : filteredInterns.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state-title">No matching interns</p>
                <p className="empty-state-desc">
                  Add an intern individually or click Bulk Import CSV above.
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
                        aria-label="Select all interns"
                      />
                    </th>
                    <th>Intern</th>
                    <th>Start Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInterns.map((intern) => (
                    <tr key={intern.id}>
                      <td className="checkbox-cell">
                        <input
                          type="checkbox"
                          checked={selectedSet.has(intern.id)}
                          onChange={() => toggleRow(intern.id)}
                          aria-label={`Select ${intern.name}`}
                        />
                      </td>
                      <td>
                        <div className="cell-primary">{intern.name}</div>
                        <div className="cell-secondary">{intern.email}</div>
                      </td>
                      <td>{intern.hire_date || '—'}</td>
                      <td>
                        <StatusBadge value={intern.status || 'active'} />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="row-actions">
                          <button
                            type="button"
                            onClick={() => openEditModal(intern)}
                            className="btn btn-secondary btn-sm"
                          >
                            <Pencil1Icon />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(intern)}
                            disabled={deleteMutation.isPending}
                            className="btn btn-danger-outline btn-sm"
                          >
                            <TrashIcon />
                            Remove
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
      </div>

      {isBulkImportOpen && (
        <BulkImportModal
          entity="interns"
          existingInterns={allInterns}
          onClose={() => setIsBulkImportOpen(false)}
          onImported={(summary) =>
            setFeedback({ variant: 'success', text: summary })
          }
        />
      )}

      {editingIntern && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-intern-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <h3 id="edit-intern-title" className="card-title">
                Edit Intern
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingIntern(null)}
                aria-label="Close modal"
              >
                <Cross2Icon />
              </button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleUpdate} className="form-stack" noValidate>
                <div className="form-field">
                  <label htmlFor="edit-intern-name" className="form-label">
                    Full Name
                  </label>
                  <input
                    id="edit-intern-name"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="input"
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="edit-intern-email" className="form-label">
                    Email Address
                  </label>
                  <input
                    id="edit-intern-email"
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="input"
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="edit-intern-status" className="form-label">
                    Status
                  </label>
                  <select
                    id="edit-intern-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as InternStatus)}
                    className="select"
                  >
                    <option value="active">Active</option>
                    <option value="graduated">Graduated</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setEditingIntern(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updateMutation.isPending}
                    className="btn btn-primary"
                  >
                    {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}

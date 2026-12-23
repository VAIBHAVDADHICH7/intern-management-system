import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Cross2Icon,
  MagnifyingGlassIcon,
  Pencil1Icon,
  PlusIcon,
  ReloadIcon,
  TrashIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { internSchema } from '../lib/validation'
import type { Intern, InternStatus } from '../types/database'
import { StatusBadge } from '../components/StatusBadge'
import { AlertBanner } from '../components/AlertBanner'

export default function InternsPage() {
  const queryClient = useQueryClient()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<InternStatus>('active')
  const [hireDate, setHireDate] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | InternStatus>('all')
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

    createMutation.mutate({
      name: parsed.data.name,
      email: parsed.data.email,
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
      email: parsed.data.email,
      status: parsed.data.status,
    })
  }

  const handleDelete = (intern: Intern) => {
    if (!window.confirm(`Remove ${intern.name} from the directory?`)) return
    setFeedback(null)
    deleteMutation.mutate(intern.id)
  }

  const filteredInterns = useMemo(() => {
    const list = internsQuery.data ?? []
    const needle = search.trim().toLowerCase()
    return list.filter((intern) => {
      const matchesStatus =
        statusFilter === 'all' || intern.status === statusFilter
      const matchesSearch =
        !needle ||
        intern.name.toLowerCase().includes(needle) ||
        intern.email.toLowerCase().includes(needle)
      return matchesStatus && matchesSearch
    })
  }, [internsQuery.data, search, statusFilter])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Interns</h1>
          <p className="page-description">
            Maintain your intern roster, onboarding status, and contact information
          </p>
        </div>
      </div>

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
              <p className="card-subtitle">Filter by onboarding status or search by name</p>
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

          <div className="table-wrap">
            {internsQuery.isLoading ? (
              <div className="empty-state">
                <ReloadIcon className="spin" /> Loading interns...
              </div>
            ) : filteredInterns.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state-title">No matching interns</p>
                <p className="empty-state-desc">
                  Try adjusting your search or add a new intern using the form.
                </p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Intern</th>
                    <th>Start Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInterns.map((intern) => (
                    <tr key={intern.id}>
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

      {editingIntern && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-intern-title">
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
    </div>
  )
}

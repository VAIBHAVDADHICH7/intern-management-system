import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircledIcon,
  InfoCircledIcon,
  LockClosedIcon,
  PersonIcon,
  PlusIcon,
  ReloadIcon,
  TrashIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { supervisorRuleSchema, supervisorSchema } from '../lib/validation'
import type {
  Intern,
  SupervisorEmailRule,
  SupervisorMatchType,
  SupervisorRecord,
} from '../types/database'
import { AlertBanner } from './AlertBanner'
import { StatusBadge } from './StatusBadge'

interface SupervisorAccessPanelProps {
  currentUserEmail: string | null
  existingInterns?: Intern[]
}

export function SupervisorAccessPanel({
  currentUserEmail,
  existingInterns = [],
}: SupervisorAccessPanelProps) {
  const queryClient = useQueryClient()

  const [supName, setSupName] = useState('')
  const [supEmail, setSupEmail] = useState('')

  const [matchType, setMatchType] = useState<SupervisorMatchType>('domain')
  const [pattern, setPattern] = useState('')
  const [ruleDescription, setRuleDescription] = useState('')

  const [testEmail, setTestEmail] = useState('')
  const [feedback, setFeedback] = useState<{
    variant: 'error' | 'success' | 'info'
    text: string
  } | null>(null)

  const supervisorsQuery = useQuery({
    queryKey: ['supervisors'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('supervisors')
        .select('*')
        .order('email', { ascending: true })
      if (error) throw error
      return (data ?? []) as SupervisorRecord[]
    },
  })

  const rulesQuery = useQuery({
    queryKey: ['supervisor-email-rules'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('supervisor_email_rules')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as SupervisorEmailRule[]
    },
  })

  const supervisors = useMemo(
    () => supervisorsQuery.data ?? [],
    [supervisorsQuery.data]
  )
  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data])

  const addSupervisorMutation = useMutation({
    mutationFn: async (payload: { name: string; email: string }) => {
      const { error } = await supabase.from('supervisors').insert([payload])
      if (error) throw error
    },
    onSuccess: (_, vars) => {
      setSupName('')
      setSupEmail('')
      void queryClient.invalidateQueries({ queryKey: ['supervisors'] })
      void queryClient.invalidateQueries({ queryKey: ['user-access-role'] })
      setFeedback({
        variant: 'success',
        text: `Added ${vars.email} as an authorized Supervisor.`,
      })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to add supervisor email.',
      })
    },
  })

  const removeSupervisorMutation = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase
        .from('supervisors')
        .delete()
        .eq('email', email)
      if (error) throw error
    },
    onSuccess: (_, email) => {
      void queryClient.invalidateQueries({ queryKey: ['supervisors'] })
      void queryClient.invalidateQueries({ queryKey: ['user-access-role'] })
      setFeedback({
        variant: 'success',
        text: `Removed supervisor access for ${email}.`,
      })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to remove supervisor email.',
      })
    },
  })

  const addRuleMutation = useMutation({
    mutationFn: async (payload: {
      match_type: SupervisorMatchType
      pattern: string
      description: string | null
    }) => {
      const { error } = await supabase
        .from('supervisor_email_rules')
        .insert([payload])
      if (error) throw error
    },
    onSuccess: (_, vars) => {
      setPattern('')
      setRuleDescription('')
      void queryClient.invalidateQueries({ queryKey: ['supervisor-email-rules'] })
      void queryClient.invalidateQueries({ queryKey: ['user-access-role'] })
      setFeedback({
        variant: 'success',
        text: `Added ${vars.match_type} rule "${vars.pattern}".`,
      })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to add email rule.',
      })
    },
  })

  const removeRuleMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('supervisor_email_rules')
        .delete()
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['supervisor-email-rules'] })
      void queryClient.invalidateQueries({ queryKey: ['user-access-role'] })
      setFeedback({ variant: 'success', text: 'Email rule deleted.' })
    },
    onError: (err) => {
      setFeedback({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete email rule.',
      })
    },
  })

  const handleAddSupervisor = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)
    const parsed = supervisorSchema.safeParse({ name: supName, email: supEmail })
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid supervisor email.',
      })
      return
    }
    const conflictsWithIntern = existingInterns.some(
      (i) => i.email.trim().toLowerCase() === parsed.data.email
    )
    if (conflictsWithIntern) {
      setFeedback({
        variant: 'error',
        text: `${parsed.data.email} is currently in the Intern Roster. Remove them from Interns first if they should log in as a Supervisor.`,
      })
      return
    }
    addSupervisorMutation.mutate(parsed.data)
  }

  const handleAddRule = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)
    const parsed = supervisorRuleSchema.safeParse({
      match_type: matchType,
      pattern,
      description: ruleDescription || undefined,
    })
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid rule pattern.',
      })
      return
    }
    addRuleMutation.mutate({
      match_type: parsed.data.match_type,
      pattern: parsed.data.pattern,
      description: parsed.data.description || null,
    })
  }

  const testResult = useMemo(() => {
    const candidate = testEmail.trim().toLowerCase()
    if (!candidate) return null

    const internMatch = existingInterns.find(
      (i) => i.email.trim().toLowerCase() === candidate
    )
    if (internMatch) {
      return {
        isSupervisor: false,
        reason: `Registered in Intern Roster (${internMatch.name}) — always opens Intern Dashboard`,
      }
    }

    const exactMatch = supervisors.find((s) => s.email.toLowerCase() === candidate)
    if (exactMatch) {
      return {
        isSupervisor: true,
        reason: `Matches supervisor email allowlist (${exactMatch.email})`,
      }
    }

    const domainPart = candidate.includes('@') ? candidate.split('@')[1] : ''
    const ruleMatch = rules.find((rule) => {
      if (rule.match_type === 'domain') {
        return domainPart === rule.pattern.toLowerCase()
      }
      return candidate.startsWith(rule.pattern.toLowerCase())
    })

    if (ruleMatch) {
      return {
        isSupervisor: true,
        reason: `Matches ${ruleMatch.match_type} rule "${ruleMatch.pattern}"`,
      }
    }

    return {
      isSupervisor: false,
      reason: 'No supervisor match — routes to restricted Intern Portal',
    }
  }, [testEmail, existingInterns, supervisors, rules])

  const normalizedSelf = currentUserEmail?.trim().toLowerCase() ?? ''

  return (
    <div>
      {feedback && (
        <AlertBanner variant={feedback.variant}>{feedback.text}</AlertBanner>
      )}

      {(supervisorsQuery.error || rulesQuery.error) && (
        <AlertBanner variant="warning">
          Could not load supervisor access tables. Push the latest migration to
          enable email-based role rules.
        </AlertBanner>
      )}

      {/* Email Role Preview Tester */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="stat-icon">
              <InfoCircledIcon />
            </span>
            <div>
              <h2 className="card-title">Email ID Role Tester</h2>
              <p className="card-subtitle">
                Verify whether an email ID resolves to Supervisor Console or
                restricted Intern Portal
              </p>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="shift-controls">
            <input
              type="email"
              className="input"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Enter any email ID to test (e.g., lead@company.com or intern@gmail.com)..."
              aria-label="Test email role routing"
            />
            {testResult && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <StatusBadge
                  value={testResult.isSupervisor ? 'active' : 'open'}
                />
                <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                  {testResult.isSupervisor ? 'Supervisor' : 'Intern'}
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  — {testResult.reason}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="two-col-layout">
        {/* Left: Forms to add supervisor emails & domain/prefix rules */}
        <div className="form-stack">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Add Supervisor Email ID</h2>
                <p className="card-subtitle">
                  Exact email IDs granted full Supervisor Console access
                </p>
              </div>
            </div>
            <div className="card-body">
              <form onSubmit={handleAddSupervisor} className="form-stack" noValidate>
                <div className="form-field">
                  <label htmlFor="sup-name" className="form-label">
                    Supervisor Name
                  </label>
                  <input
                    id="sup-name"
                    className="input"
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    placeholder="Priya Nair"
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="sup-email" className="form-label">
                    Supervisor Email ID
                  </label>
                  <input
                    id="sup-email"
                    type="email"
                    className="input"
                    value={supEmail}
                    onChange={(e) => setSupEmail(e.target.value)}
                    placeholder="priya@company.com"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary btn-block"
                  disabled={addSupervisorMutation.isPending}
                >
                  {addSupervisorMutation.isPending ? (
                    <ReloadIcon className="spin" />
                  ) : (
                    <PlusIcon />
                  )}
                  Authorize Supervisor Email
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Add Email Domain / Prefix Rule</h2>
                <p className="card-subtitle">
                  Automatically classify matching email IDs as Supervisors
                </p>
              </div>
            </div>
            <div className="card-body">
              <form onSubmit={handleAddRule} className="form-stack" noValidate>
                <div className="form-field">
                  <label htmlFor="rule-type" className="form-label">
                    Rule Type
                  </label>
                  <select
                    id="rule-type"
                    className="select"
                    value={matchType}
                    onChange={(e) =>
                      setMatchType(e.target.value as SupervisorMatchType)
                    }
                  >
                    <option value="domain">Email Domain (e.g. company.com)</option>
                    <option value="prefix">Email Prefix (e.g. supervisor.)</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="rule-pattern" className="form-label">
                    {matchType === 'domain' ? 'Domain' : 'Prefix'}
                  </label>
                  <input
                    id="rule-pattern"
                    className="input"
                    value={pattern}
                    onChange={(e) => setPattern(e.target.value)}
                    placeholder={
                      matchType === 'domain' ? 'company.com' : 'supervisor.'
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="rule-desc" className="form-label">
                    Note (optional)
                  </label>
                  <input
                    id="rule-desc"
                    className="input"
                    value={ruleDescription}
                    onChange={(e) => setRuleDescription(e.target.value)}
                    placeholder="Corporate staff domain"
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-secondary btn-block"
                  disabled={addRuleMutation.isPending}
                >
                  <PlusIcon />
                  Add Differentiation Rule
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Right: Tables for exact emails and rules */}
        <div className="form-stack">
          <div className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <PersonIcon style={{ color: 'var(--primary)' }} />
                <div>
                  <h2 className="card-title">
                    Authorized Supervisor Emails ({supervisors.length})
                  </h2>
                  <p className="card-subtitle">
                    Users with these email IDs sign into the Supervisor Console
                  </p>
                </div>
              </div>
            </div>
            <div className="table-wrap">
              {supervisors.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-state-title">No supervisor emails listed</p>
                  <p className="empty-state-desc">
                    Add a supervisor email ID on the left to authorize them.
                  </p>
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Supervisor</th>
                      <th>Email ID</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {supervisors.map((sup) => {
                      const isSelf = sup.email.toLowerCase() === normalizedSelf
                      return (
                        <tr key={sup.email}>
                          <td className="cell-primary">
                            {sup.name || 'Supervisor'}
                          </td>
                          <td>
                            <code>{sup.email}</code>
                            {isSelf && (
                              <span
                                className="badge badge-success"
                                style={{ marginLeft: 8 }}
                              >
                                <CheckCircledIcon /> You
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              disabled={isSelf || removeSupervisorMutation.isPending}
                              title={
                                isSelf
                                  ? 'Cannot remove your own active supervisor email'
                                  : 'Revoke supervisor email'
                              }
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Remove supervisor privileges for ${sup.email}?`
                                  )
                                ) {
                                  removeSupervisorMutation.mutate(sup.email)
                                }
                              }}
                            >
                              <TrashIcon />
                              Remove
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

          <div className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <LockClosedIcon style={{ color: 'var(--primary)' }} />
                <div>
                  <h2 className="card-title">
                    Email Pattern Rules ({rules.length})
                  </h2>
                  <p className="card-subtitle">
                    Any unmatching email automatically enters the restricted Intern
                    Portal
                  </p>
                </div>
              </div>
            </div>
            <div className="table-wrap">
              {rules.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-state-title">No domain or prefix rules yet</p>
                  <p className="empty-state-desc">
                    Add a domain rule (like <code>company.com</code>) or rely on
                    exact supervisor emails above.
                  </p>
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Match Type</th>
                      <th>Pattern</th>
                      <th>Note</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((rule) => (
                      <tr key={rule.id}>
                        <td>
                          <StatusBadge value="open" />{' '}
                          <span style={{ textTransform: 'capitalize', marginLeft: 4 }}>
                            {rule.match_type}
                          </span>
                        </td>
                        <td>
                          <code>
                            {rule.match_type === 'domain'
                              ? `@${rule.pattern}`
                              : `${rule.pattern}*`}
                          </code>
                        </td>
                        <td>{rule.description || '—'}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            disabled={removeRuleMutation.isPending}
                            onClick={() => removeRuleMutation.mutate(rule.id)}
                          >
                            <TrashIcon />
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

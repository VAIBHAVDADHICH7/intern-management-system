import { useState, type FormEvent } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import {
  EnvelopeClosedIcon,
  LockClosedIcon,
  ReloadIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { authSchema } from '../lib/validation'
import { AlertBanner } from '../components/AlertBanner'
import { ConnectionCheck } from '../components/ConnectionCheck'

interface LoginPageProps {
  navigate: NavigateFunction
  onLogin: () => void
  onSignup: () => void
}

export default function LoginPage({
  navigate,
  onLogin,
  onSignup,
}: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'error' | 'success' | 'info'
    text: string
  } | null>(null)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)

    const parsed = authSchema.safeParse({ email, password })
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid credentials.',
      })
      return
    }

    setIsSubmitting(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        })
        if (error) {
          setFeedback({
            variant: 'error',
            text: `Sign in failed: ${error.message}`,
          })
          return
        }
        navigate('/', { replace: true })
        onLogin()
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
        })
        if (error) {
          setFeedback({
            variant: 'error',
            text: `Sign up failed: ${error.message}`,
          })
          return
        }
        if (data.session) {
          navigate('/', { replace: true })
          onSignup()
        } else {
          setFeedback({
            variant: 'success',
            text: 'Account created! Check your email for the verification link before signing in.',
          })
          setMode('login')
        }
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-mark">IM</div>
          <h1 className="auth-title">Intern Management System</h1>
          <p className="auth-subtitle">
            {mode === 'login'
              ? 'Sign in to manage interns, tasks, and submissions'
              : 'Create an account to access the workspace'}
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <div className="segmented" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`segmented-btn ${mode === 'login' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('login')
                setFeedback(null)
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`segmented-btn ${mode === 'signup' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('signup')
                setFeedback(null)
              }}
            >
              Create Account
            </button>
          </div>
        </div>

        {feedback && (
          <AlertBanner variant={feedback.variant}>{feedback.text}</AlertBanner>
        )}

        <form onSubmit={handleSubmit} className="form-stack" noValidate>
          <div className="form-field">
            <label htmlFor="auth-email" className="form-label">
              Email address
            </label>
            <div style={{ position: 'relative' }}>
              <EnvelopeClosedIcon
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#64748b',
                }}
              />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="input"
                style={{ paddingLeft: 34 }}
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="auth-password" className="form-label">
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <LockClosedIcon
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#64748b',
                }}
              />
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="input"
                style={{ paddingLeft: 34 }}
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn btn-primary btn-block"
            style={{ marginTop: 4, padding: '10px 16px' }}
          >
            {isSubmitting && <ReloadIcon className="spin" />}
            {mode === 'login'
              ? isSubmitting
                ? 'Signing in...'
                : 'Sign In'
              : isSubmitting
                ? 'Creating account...'
                : 'Create Account'}
          </button>
        </form>

        <div className="auth-footer" style={{ flexDirection: 'column', gap: 10, alignItems: 'center' }}>
          <p
            style={{
              fontSize: 12.5,
              color: 'var(--text-muted)',
              textAlign: 'center',
              lineHeight: 1.45,
            }}
          >
            Role routing is automatic: emails added to the Intern roster always
            open the restricted Intern Dashboard; authorized Supervisor emails
            open the Supervisor Console.
          </p>
          <ConnectionCheck />
        </div>
      </div>
    </div>
  )
}

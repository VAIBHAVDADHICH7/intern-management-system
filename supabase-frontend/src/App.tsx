import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { ReloadIcon } from '@radix-ui/react-icons'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { useUserAccess } from './hooks/useUserAccess'
import { useRealtimeSync } from './hooks/useRealtimeSync'
import { AlertBanner } from './components/AlertBanner'

const LoginPage = lazy(() => import('./pages/LoginPage'))
const AdminModule = lazy(() => import('./modules/admin/AdminModule'))
const InternModule = lazy(() => import('./modules/intern/InternModule'))

function FullScreenLoading({ label }: { label: string }) {
  return (
    <div className="loading-center">
      <ReloadIcon className="spin" />
      {label}
    </div>
  )
}

function App() {
  const [checkingSession, setCheckingSession] = useState(isSupabaseConfigured)
  const [authenticated, setAuthenticated] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [appMetadataRole, setAppMetadataRole] = useState<unknown>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!isSupabaseConfigured) return

    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      const sessionUser = data.session?.user
      if (sessionUser) {
        setAuthenticated(true)
        setUserId(sessionUser.id)
        setUserEmail(sessionUser.email ?? null)
        setAppMetadataRole(sessionUser.app_metadata?.role ?? null)
      } else {
        setAuthenticated(false)
        setUserId(null)
        setUserEmail(null)
        setAppMetadataRole(null)
      }
      setCheckingSession(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const sessionUser = session?.user
      if (sessionUser) {
        setAuthenticated(true)
        setUserId(sessionUser.id)
        setUserEmail(sessionUser.email ?? null)
        setAppMetadataRole(sessionUser.app_metadata?.role ?? null)
      } else {
        setAuthenticated(false)
        setUserId(null)
        setUserEmail(null)
        setAppMetadataRole(null)
        navigate('/login', { replace: true })
      }
      setCheckingSession(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [navigate])

  const access = useUserAccess({
    userId: authenticated ? userId : null,
    userEmail: authenticated ? userEmail : null,
    appMetadataRole: authenticated ? appMetadataRole : null,
  })

  useRealtimeSync(authenticated)

  if (!isSupabaseConfigured) {
    return (
      <div className="auth-screen">
        <div className="auth-card" style={{ maxWidth: 520 }}>
          <div className="auth-header">
            <div className="brand-mark">IM</div>
            <h1 className="auth-title">Supabase Configuration Required</h1>
            <p className="auth-subtitle">
              Add your public Supabase project settings to continue
            </p>
          </div>
          <AlertBanner variant="warning">
            Missing <code>VITE_SUPABASE_URL</code> or{' '}
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>. Set them in{' '}
            <code>supabase-frontend/.env.local</code> for local development or in
            your Vercel Project Environment Variables and redeploy.
          </AlertBanner>
        </div>
      </div>
    )
  }

  if (checkingSession || (authenticated && access.isLoading)) {
    return <FullScreenLoading label="Verifying workspace access..." />
  }

  if (!authenticated) {
    return (
      <Suspense fallback={<FullScreenLoading label="Loading sign in..." />}>
        <Routes>
          <Route
            path="/login"
            element={
              <LoginPage
                navigate={navigate}
                onLogin={() => setAuthenticated(true)}
                onSignup={() => setAuthenticated(true)}
              />
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    )
  }

  const isSupervisor = access.isSupervisor
  const defaultHome = isSupervisor ? '/admin/dashboard' : '/intern/dashboard'

  return (
    <Suspense
      fallback={
        <FullScreenLoading
          label={
            isSupervisor
              ? 'Loading Supervisor Console...'
              : 'Loading Intern Portal...'
          }
        />
      }
    >
      <Routes>
        <Route path="/" element={<Navigate to={defaultHome} replace />} />
        <Route path="/login" element={<Navigate to={defaultHome} replace />} />
        <Route path="/dashboard" element={<Navigate to={defaultHome} replace />} />
        <Route
          path="/interns"
          element={
            <Navigate
              to={isSupervisor ? '/admin/interns' : '/intern/dashboard'}
              replace
            />
          }
        />
        <Route
          path="/tasks"
          element={
            <Navigate
              to={isSupervisor ? '/admin/tasks' : '/intern/tasks'}
              replace
            />
          }
        />
        <Route
          path="/submissions"
          element={
            <Navigate
              to={isSupervisor ? '/admin/submissions' : '/intern/submissions'}
              replace
            />
          }
        />

        <Route
          path="/admin/*"
          element={
            isSupervisor ? (
              <AdminModule userEmail={userEmail} />
            ) : (
              <Navigate to="/intern/dashboard" replace />
            )
          }
        />

        <Route
          path="/intern/*"
          element={
            isSupervisor ? (
              <Navigate to="/admin/dashboard" replace />
            ) : (
              <InternModule
                userEmail={userEmail}
                internProfile={access.internProfile}
              />
            )
          }
        />

        <Route path="*" element={<Navigate to={defaultHome} replace />} />
      </Routes>
    </Suspense>
  )
}

export default App

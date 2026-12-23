import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircledIcon,
  DashboardIcon,
  ExitIcon,
  FileTextIcon,
  PersonIcon,
  ReloadIcon,
} from '@radix-ui/react-icons'
import { supabase } from './lib/supabase'
import Dashboard from './pages/Dashboard'
import InternsPage from './pages/InternsPage'
import TasksPage from './pages/TasksPage'
import SubmissionsPage from './pages/SubmissionsPage'
import LoginPage from './pages/LoginPage'
import { ConnectionCheck } from './components/ConnectionCheck'

type Section = 'dashboard' | 'interns' | 'tasks' | 'submissions'

function App() {
  const [checkingSession, setCheckingSession] = useState(true)
  const [authenticated, setAuthenticated] = useState(false)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [section, setSection] = useState<Section>('dashboard')
  const navigate = useNavigate()

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      if (data.session) {
        setAuthenticated(true)
        setUserEmail(data.session.user?.email ?? null)
      } else {
        setAuthenticated(false)
        setUserEmail(null)
      }
      setCheckingSession(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setAuthenticated(true)
        setUserEmail(session.user.email ?? null)
      } else {
        setAuthenticated(false)
        setUserEmail(null)
        navigate('/login')
      }
      setCheckingSession(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [navigate])

  if (checkingSession) {
    return (
      <div className="loading-center">
        <ReloadIcon className="spin" />
        Loading workspace...
      </div>
    )
  }

  if (!authenticated) {
    return (
      <LoginPage
        navigate={navigate}
        onLogin={() => setAuthenticated(true)}
        onSignup={() => setAuthenticated(true)}
      />
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">IM</div>
            <div>
              <div className="brand-title">Intern Management System</div>
              <div className="brand-subtitle">Supervisor Workspace</div>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Workspace sections">
            <button
              type="button"
              onClick={() => setSection('dashboard')}
              aria-current={section === 'dashboard' ? 'page' : undefined}
              className={`nav-tab ${section === 'dashboard' ? 'is-active' : ''}`}
            >
              <DashboardIcon />
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setSection('interns')}
              aria-current={section === 'interns' ? 'page' : undefined}
              className={`nav-tab ${section === 'interns' ? 'is-active' : ''}`}
            >
              <PersonIcon />
              Interns
            </button>
            <button
              type="button"
              onClick={() => setSection('tasks')}
              aria-current={section === 'tasks' ? 'page' : undefined}
              className={`nav-tab ${section === 'tasks' ? 'is-active' : ''}`}
            >
              <CheckCircledIcon />
              Tasks
            </button>
            <button
              type="button"
              onClick={() => setSection('submissions')}
              aria-current={section === 'submissions' ? 'page' : undefined}
              className={`nav-tab ${section === 'submissions' ? 'is-active' : ''}`}
            >
              <FileTextIcon />
              Submissions
            </button>
          </nav>

          <div className="topbar-actions">
            <ConnectionCheck />
            {userEmail && (
              <span className="user-pill" title={userEmail}>
                {userEmail}
              </span>
            )}
            <button
              type="button"
              onClick={() => void supabase.auth.signOut()}
              className="btn btn-secondary btn-sm"
            >
              <ExitIcon />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        {section === 'dashboard' && <Dashboard />}
        {section === 'interns' && <InternsPage />}
        {section === 'tasks' && <TasksPage />}
        {section === 'submissions' && <SubmissionsPage />}
      </main>
    </div>
  )
}

export default App
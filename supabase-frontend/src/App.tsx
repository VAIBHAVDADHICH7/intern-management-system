import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircledIcon,
  Cross2Icon,
  DashboardIcon,
  DoubleArrowLeftIcon,
  DoubleArrowRightIcon,
  ExitIcon,
  FileTextIcon,
  HamburgerMenuIcon,
  PersonIcon,
  ReloadIcon,
} from '@radix-ui/react-icons'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { useUserAccess } from './hooks/useUserAccess'
import { useRealtimeSync } from './hooks/useRealtimeSync'
import Dashboard from './pages/Dashboard'
import InternsPage from './pages/InternsPage'
import TasksPage from './pages/TasksPage'
import SubmissionsPage from './pages/SubmissionsPage'
import InternOverviewPage from './pages/intern/InternOverviewPage'
import InternTasksPage from './pages/intern/InternTasksPage'
import InternSubmissionsPage from './pages/intern/InternSubmissionsPage'
import LoginPage from './pages/LoginPage'
import { ConnectionCheck } from './components/ConnectionCheck'
import { AlertBanner } from './components/AlertBanner'

type Section = 'dashboard' | 'interns' | 'tasks' | 'submissions'

const ADMIN_NAV_ITEMS: Array<{
  id: Section
  label: string
  icon: typeof DashboardIcon
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: DashboardIcon },
  { id: 'interns', label: 'Interns', icon: PersonIcon },
  { id: 'tasks', label: 'Tasks', icon: CheckCircledIcon },
  { id: 'submissions', label: 'Submissions', icon: FileTextIcon },
]

const INTERN_NAV_ITEMS: Array<{
  id: Section
  label: string
  icon: typeof DashboardIcon
}> = [
  { id: 'dashboard', label: 'My Workspace', icon: DashboardIcon },
  { id: 'tasks', label: 'My Tasks', icon: CheckCircledIcon },
  { id: 'submissions', label: 'My Submissions', icon: FileTextIcon },
]

function getInitials(email: string | null): string {
  if (!email) return 'IM'
  const prefix = email.split('@')[0] || 'IM'
  return prefix.slice(0, 2).toUpperCase()
}

function App() {
  const [checkingSession, setCheckingSession] = useState(isSupabaseConfigured)
  const [authenticated, setAuthenticated] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [appMetadataRole, setAppMetadataRole] = useState<unknown>(null)
  const [section, setSection] = useState<Section>('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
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
        setSection('dashboard')
        navigate('/login')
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
    return (
      <div className="loading-center">
        <ReloadIcon className="spin" />
        Verifying workspace access...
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

  const isSupervisor = access.isSupervisor
  const navItems = isSupervisor ? ADMIN_NAV_ITEMS : INTERN_NAV_ITEMS
  const activeSection: Section =
    !isSupervisor && section === 'interns' ? 'dashboard' : section

  const handleSelectSection = (next: Section) => {
    if (!isSupervisor && next === 'interns') return
    setSection(next)
    setMobileMenuOpen(false)
  }

  return (
    <div className="workspace-layout">
      <div
        className={`mobile-drawer-backdrop ${mobileMenuOpen ? 'is-open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      <aside
        className={`sidebar ${sidebarCollapsed ? 'is-collapsed' : ''} ${
          mobileMenuOpen ? 'is-mobile-open' : ''
        }`}
        aria-label="Primary sidebar"
      >
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-mark">IM</div>
            {!sidebarCollapsed && (
              <div>
                <div className="brand-title">InternHub</div>
                <div className="brand-subtitle">
                  {isSupervisor ? 'Management Suite' : 'Intern Portal'}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className="collapse-btn"
            onClick={() => {
              if (mobileMenuOpen) {
                setMobileMenuOpen(false)
              } else {
                setSidebarCollapsed((prev) => !prev)
              }
            }}
            aria-label={
              sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'
            }
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {mobileMenuOpen ? (
              <Cross2Icon />
            ) : sidebarCollapsed ? (
              <DoubleArrowRightIcon />
            ) : (
              <DoubleArrowLeftIcon />
            )}
          </button>
        </div>

        {!sidebarCollapsed && (
          <div
            className={`sidebar-role-pill ${isSupervisor ? '' : 'is-intern'}`}
          >
            {isSupervisor ? 'Supervisor Console' : 'Intern Portal (Restricted)'}
          </div>
        )}

        {!sidebarCollapsed && (
          <div className="sidebar-section-label">
            {isSupervisor ? 'Management' : 'My Workspace'}
          </div>
        )}

        <nav className="sidebar-nav" aria-label="Workspace sections">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeSection === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSection(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`sidebar-item ${isActive ? 'is-active' : ''}`}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon style={{ flexShrink: 0 }} />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          {!sidebarCollapsed && <ConnectionCheck />}

          <div className="sidebar-user-card">
            <div className="user-avatar">{getInitials(userEmail)}</div>
            {!sidebarCollapsed && (
              <div className="user-meta">
                <div className="user-welcome">
                  {isSupervisor ? 'Signed in as Supervisor' : 'Signed in as Intern'}
                </div>
                <div className="user-email-text" title={userEmail ?? undefined}>
                  {access.internProfile?.name || userEmail || 'User'}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="btn btn-secondary btn-sm btn-block"
            title="Sign Out"
          >
            <ExitIcon />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      <div className="workspace-main">
        <header className="mobile-topbar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open menu"
          >
            <HamburgerMenuIcon />
            Menu
          </button>
          <div className="brand-title">
            {isSupervisor ? 'InternHub Supervisor' : 'InternHub Portal'}
          </div>
          <ConnectionCheck />
        </header>

        <main className="main-content">
          {isSupervisor ? (
            <>
              {activeSection === 'dashboard' && <Dashboard />}
              {activeSection === 'interns' && (
                <InternsPage currentUserEmail={userEmail} />
              )}
              {activeSection === 'tasks' && <TasksPage />}
              {activeSection === 'submissions' && <SubmissionsPage />}
            </>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <InternOverviewPage
                  userEmail={userEmail}
                  internProfile={access.internProfile}
                />
              )}
              {activeSection === 'tasks' && (
                <InternTasksPage internProfile={access.internProfile} />
              )}
              {activeSection === 'submissions' && (
                <InternSubmissionsPage internProfile={access.internProfile} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

export default App

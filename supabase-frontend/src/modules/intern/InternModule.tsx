import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import {
  CheckCircledIcon,
  DashboardIcon,
  FileTextIcon,
  ReloadIcon,
} from '@radix-ui/react-icons'
import type { Intern } from '../../types/database'
import { PortalShell, type PortalNavItem } from '../../components/PortalShell'

const InternOverviewPage = lazy(
  () => import('../../pages/intern/InternOverviewPage')
)
const InternTasksPage = lazy(() => import('../../pages/intern/InternTasksPage'))
const InternSubmissionsPage = lazy(
  () => import('../../pages/intern/InternSubmissionsPage')
)

const INTERN_NAV_ITEMS: PortalNavItem[] = [
  { to: '/intern/dashboard', label: 'My Workspace', icon: DashboardIcon },
  { to: '/intern/tasks', label: 'My Tasks', icon: CheckCircledIcon },
  { to: '/intern/submissions', label: 'My Submissions', icon: FileTextIcon },
]

interface InternModuleProps {
  userEmail: string | null
  internProfile: Intern | null
}

function ModuleLoading() {
  return (
    <div className="empty-state">
      <ReloadIcon className="spin" /> Loading intern workspace...
    </div>
  )
}

export default function InternModule({
  userEmail,
  internProfile,
}: InternModuleProps) {
  return (
    <PortalShell
      isSupervisor={false}
      brandSubtitle="Intern Portal"
      mobileTitle="InternHub Portal"
      roleBadgeLabel="Intern Portal (Restricted)"
      sectionLabel="My Workspace"
      navItems={INTERN_NAV_ITEMS}
      userEmail={userEmail}
      displayName={internProfile?.name || userEmail || 'Intern'}
    >
      <Suspense fallback={<ModuleLoading />}>
        <Routes>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route
            path="dashboard"
            element={
              <InternOverviewPage
                userEmail={userEmail}
                internProfile={internProfile}
              />
            }
          />
          <Route
            path="tasks"
            element={<InternTasksPage internProfile={internProfile} />}
          />
          <Route
            path="submissions"
            element={<InternSubmissionsPage internProfile={internProfile} />}
          />
          <Route
            path="*"
            element={<Navigate to="/intern/dashboard" replace />}
          />
        </Routes>
      </Suspense>
    </PortalShell>
  )
}

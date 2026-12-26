import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import {
  CheckCircledIcon,
  DashboardIcon,
  FileTextIcon,
  PersonIcon,
  ReloadIcon,
} from '@radix-ui/react-icons'
import { PortalShell, type PortalNavItem } from '../../components/PortalShell'

const Dashboard = lazy(() => import('../../pages/Dashboard'))
const InternsPage = lazy(() => import('../../pages/InternsPage'))
const TasksPage = lazy(() => import('../../pages/TasksPage'))
const SubmissionsPage = lazy(() => import('../../pages/SubmissionsPage'))

const ADMIN_NAV_ITEMS: PortalNavItem[] = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: DashboardIcon },
  { to: '/admin/interns', label: 'Interns', icon: PersonIcon },
  { to: '/admin/tasks', label: 'Tasks', icon: CheckCircledIcon },
  { to: '/admin/submissions', label: 'Submissions', icon: FileTextIcon },
]

interface AdminModuleProps {
  userEmail: string | null
}

function ModuleLoading() {
  return (
    <div className="empty-state">
      <ReloadIcon className="spin" /> Loading admin view...
    </div>
  )
}

export default function AdminModule({ userEmail }: AdminModuleProps) {
  return (
    <PortalShell
      isSupervisor={true}
      brandSubtitle="Management Suite"
      mobileTitle="InternHub Supervisor"
      roleBadgeLabel="Supervisor Console"
      sectionLabel="Management"
      navItems={ADMIN_NAV_ITEMS}
      userEmail={userEmail}
      displayName={userEmail || 'Supervisor'}
    >
      <Suspense fallback={<ModuleLoading />}>
        <Routes>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route
            path="interns"
            element={<InternsPage currentUserEmail={userEmail} />}
          />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="submissions" element={<SubmissionsPage />} />
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Routes>
      </Suspense>
    </PortalShell>
  )
}

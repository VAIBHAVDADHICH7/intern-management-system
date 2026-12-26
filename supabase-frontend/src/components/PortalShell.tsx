import { useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import {
  Cross2Icon,
  DoubleArrowLeftIcon,
  DoubleArrowRightIcon,
  ExitIcon,
  HamburgerMenuIcon,
} from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { ConnectionCheck } from './ConnectionCheck'

export interface PortalNavItem {
  to: string
  label: string
  icon: ComponentType<{ style?: CSSProperties }>
}

interface PortalShellProps {
  isSupervisor: boolean
  brandSubtitle: string
  mobileTitle: string
  roleBadgeLabel: string
  sectionLabel: string
  navItems: PortalNavItem[]
  userEmail: string | null
  displayName: string
  children: ReactNode
}

function getInitials(email: string | null): string {
  if (!email) return 'IM'
  const prefix = email.split('@')[0] || 'IM'
  return prefix.slice(0, 2).toUpperCase()
}

export function PortalShell({
  isSupervisor,
  brandSubtitle,
  mobileTitle,
  roleBadgeLabel,
  sectionLabel,
  navItems,
  userEmail,
  displayName,
  children,
}: PortalShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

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
                <div className="brand-subtitle">{brandSubtitle}</div>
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
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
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
          <div className={`sidebar-role-pill ${isSupervisor ? '' : 'is-intern'}`}>
            {roleBadgeLabel}
          </div>
        )}

        {!sidebarCollapsed && (
          <div className="sidebar-section-label">{sectionLabel}</div>
        )}

        <nav className="sidebar-nav" aria-label="Workspace sections">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `sidebar-item ${isActive ? 'is-active' : ''}`
                }
                style={{ textDecoration: 'none' }}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon style={{ flexShrink: 0 }} />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </NavLink>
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
                  {displayName}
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
          <div className="brand-title">{mobileTitle}</div>
          <ConnectionCheck />
        </header>

        <main className="main-content">{children}</main>
      </div>
    </div>
  )
}

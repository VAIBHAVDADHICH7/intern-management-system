import type { ReactNode } from 'react'
import {
  CheckCircledIcon,
  ExclamationTriangleIcon,
} from '@radix-ui/react-icons'

interface AlertBannerProps {
  variant: 'error' | 'success' | 'info' | 'warning'
  children: ReactNode
}

export function AlertBanner({ variant, children }: AlertBannerProps) {
  return (
    <div className={`alert alert-${variant}`} role="status">
      {variant === 'success' ? (
        <CheckCircledIcon style={{ flexShrink: 0, marginTop: 2 }} />
      ) : (
        <ExclamationTriangleIcon style={{ flexShrink: 0, marginTop: 2 }} />
      )}
      <div>{children}</div>
    </div>
  )
}

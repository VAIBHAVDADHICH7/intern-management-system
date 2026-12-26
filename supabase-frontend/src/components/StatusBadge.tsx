interface StatusBadgeProps {
  value: string
}

const STATUS_VARIANTS: Record<string, string> = {
  active: 'badge-success',
  completed: 'badge-success',
  graded: 'badge-success',
  'checked-in': 'badge-success',
  'in-progress': 'badge-warning',
  pending: 'badge-warning',
  open: 'badge-info',
  graduated: 'badge-neutral',
  inactive: 'badge-neutral',
  'checked-out': 'badge-neutral',
}

export function StatusBadge({ value }: StatusBadgeProps) {
  const variant = STATUS_VARIANTS[value] ?? 'badge-neutral'
  return <span className={`badge ${variant}`}>{value}</span>
}

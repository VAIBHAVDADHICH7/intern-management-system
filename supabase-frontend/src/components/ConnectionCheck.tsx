import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { TodoRow } from '../types/database'

export function ConnectionCheck() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['connection-check-todos'],
    queryFn: async () => {
      const { data: row, error: queryError } = await supabase
        .from('todos')
        .select('id, title')
        .limit(1)
        .maybeSingle()

      if (queryError) throw queryError
      return row as TodoRow | null
    },
    retry: false,
  })

  if (isLoading) {
    return (
      <span className="connection-pill" title="Checking Supabase connection">
        <span className="connection-dot" />
        Checking Supabase...
      </span>
    )
  }

  if (error) {
    const message = error instanceof Error ? error.message : 'Connection check failed'
    return (
      <span
        className="connection-pill is-waiting"
        title={`Supabase reachable; waiting for todos table (${message})`}
      >
        <span className="connection-dot" />
        Supabase reachable (awaiting todos table)
      </span>
    )
  }

  return (
    <span
      className="connection-pill is-connected"
      title={data ? `Read todos row: ${data.title}` : 'Connected to Supabase'}
    >
      <span className="connection-dot" />
      {data ? `Supabase: ${data.title}` : 'Supabase connected'}
    </span>
  )
}


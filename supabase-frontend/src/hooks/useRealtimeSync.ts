import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

export function useRealtimeSync(enabled: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled || !isSupabaseConfigured) return

    const channel = supabase
      .channel('internhub-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'interns' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['interns'] })
          void queryClient.invalidateQueries({ queryKey: ['dashboard-interns'] })
          void queryClient.invalidateQueries({ queryKey: ['user-access-role'] })
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['tasks'] })
          void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] })
          void queryClient.invalidateQueries({ queryKey: ['intern-tasks'] })
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'submissions' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['submissions'] })
          void queryClient.invalidateQueries({ queryKey: ['dashboard-submissions'] })
          void queryClient.invalidateQueries({ queryKey: ['intern-submissions'] })
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'attendance_logs' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['dashboard-attendance'] })
          void queryClient.invalidateQueries({ queryKey: ['intern-attendance'] })
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [enabled, queryClient])
}

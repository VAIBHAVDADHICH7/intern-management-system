import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Intern } from '../types/database'

interface UseUserAccessParams {
  userId: string | null
  userEmail: string | null
  appMetadataRole: unknown
}

export type EffectiveRole = 'supervisor' | 'intern'

export interface UserAccessState {
  role: EffectiveRole
  isSupervisor: boolean
  accessSource: string
  internProfile: Intern | null
  isLoading: boolean
  error: Error | null
  refetch: () => void
}

function isSupervisorRoleValue(val: unknown): boolean {
  return val === 'supervisor' || val === 'admin'
}

export function useUserAccess({
  userId,
  userEmail,
  appMetadataRole,
}: UseUserAccessParams): UserAccessState {
  const normalizedEmail = userEmail?.trim().toLowerCase() || ''

  const accessQuery = useQuery({
    queryKey: ['user-access-role', userId, normalizedEmail, appMetadataRole],
    enabled: Boolean(userId),
    queryFn: async () => {
      if (!userId) {
        return {
          role: 'intern' as EffectiveRole,
          source: 'Unauthenticated',
          internProfile: null as Intern | null,
        }
      }

      // 1. Intern roster check FIRST:
      // If this email or user_id is registered in `public.interns`, ALWAYS open the Intern Dashboard (never Supervisor).
      const byAuth = await supabase
        .from('interns')
        .select('*')
        .eq('auth_user_id', userId)
        .maybeSingle()

      if (!byAuth.error && byAuth.data) {
        return {
          role: 'intern' as EffectiveRole,
          source: 'Intern roster profile',
          internProfile: byAuth.data as Intern,
        }
      }

      if (normalizedEmail) {
        const byEmail = await supabase
          .from('interns')
          .select('*')
          .ilike('email', normalizedEmail)
          .maybeSingle()

        if (!byEmail.error && byEmail.data) {
          return {
            role: 'intern' as EffectiveRole,
            source: 'Intern roster email',
            internProfile: byEmail.data as Intern,
          }
        }
      }

      // 2. Only when NOT an intern, evaluate Supervisor permissions
      if (isSupervisorRoleValue(appMetadataRole)) {
        return {
          role: 'supervisor' as EffectiveRole,
          source: 'Auth app metadata',
          internProfile: null as Intern | null,
        }
      }

      if (normalizedEmail) {
        const supResult = await supabase
          .from('supervisors')
          .select('email')
          .eq('email', normalizedEmail)
          .maybeSingle()

        if (!supResult.error && supResult.data) {
          return {
            role: 'supervisor' as EffectiveRole,
            source: 'Supervisor email allowlist',
            internProfile: null as Intern | null,
          }
        }
      }

      const roleResult = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle()

      if (!roleResult.error && isSupervisorRoleValue(roleResult.data?.role)) {
        return {
          role: 'supervisor' as EffectiveRole,
          source: 'Supervisor email rule / role record',
          internProfile: null as Intern | null,
        }
      }

      return {
        role: 'intern' as EffectiveRole,
        source: 'Restricted default access',
        internProfile: null as Intern | null,
      }
    },
    retry: false,
  })

  const resolvedRole: EffectiveRole = accessQuery.data?.role ?? 'intern'

  return {
    role: resolvedRole,
    isSupervisor: resolvedRole === 'supervisor',
    accessSource: accessQuery.data?.source ?? 'Restricted default access',
    internProfile: accessQuery.data?.internProfile ?? null,
    isLoading: Boolean(userId) && accessQuery.isLoading,
    error: (accessQuery.error as Error | null) ?? null,
    refetch: () => {
      void accessQuery.refetch()
    },
  }
}

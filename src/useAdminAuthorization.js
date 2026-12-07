import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { classifyAdminClaims } from './lib/adminAuthorization'

function getErrorMessage(error) {
  return typeof error?.message === 'string' ? error.message : String(error)
}

export function useAdminAuthorization(user, enabled = user?.app_metadata?.role === 'admin') {
  const [verification, setVerification] = useState(null)

  useEffect(() => {
    let active = true

    if (!user || !enabled) return undefined

    Promise.resolve()
      .then(() => {
        if (!isSupabaseConfigured || !supabase) {
          throw new Error('Supabase authentication is not configured.')
        }
        return supabase.auth.getClaims()
      })
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setVerification({ user, status: 'error', error: getErrorMessage(error) })
          return
        }
        setVerification({
          user,
          status: classifyAdminClaims(data?.claims, user.id),
          error: '',
        })
      })
      .catch((error) => {
        if (active) setVerification({ user, status: 'error', error: getErrorMessage(error) })
      })

    return () => { active = false }
  }, [user, enabled])

  if (!user) return { status: 'signed-out', error: '' }
  if (!enabled) return { status: 'role-required', error: '' }
  if (verification?.user !== user) return { status: 'checking', error: '' }
  return verification
}

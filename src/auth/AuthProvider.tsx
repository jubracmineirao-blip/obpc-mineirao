import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { database, supabase } from '../lib/supabase'

type Profile = {
  id: string
  full_name: string
  birth_date: string | null
  allow_secretary_contact: boolean
  share_photo_with_secretary: boolean
  phone: string | null
  gender: string | null
  onboarding_completed_at: string | null
  status: 'pending' | 'approved' | 'rejected' | 'blocked'
  role: 'admin' | 'member'
  prayer_access: boolean
}
type Assignment = { department_id: string; role: 'member' | 'leader' | 'vice'; can_delete: boolean }
type AuthState = {
  session: Session | null; profile: Profile | null; assignments: Assignment[]
  loading: boolean; failed: boolean; recovery: boolean; refresh: () => void
  managementMode: boolean; toggleManagement: () => void; clearRecovery: () => void
}
const Auth = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [context, setContext] = useState<{ id: string; profile: Profile | null; assignments: Assignment[]; failed: boolean; revision: number }>()
  const [managementId,setManagementId] = useState<string | null>(null)
  const [recovery, setRecovery] = useState(false)
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision((value) => value + 1), [])
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      setAuthReady(true)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') {setRecovery(false);setManagementId(null)}
    })
    window.addEventListener('focus', refresh)
    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])
  const id = session?.user.id
  useEffect(() => {
    if (!id) return
    let active = true
    const client = database()
    void Promise.all([
      (async () => {
        const common = 'id,full_name,birth_date,phone,gender,onboarding_completed_at,status,role,prayer_access'
        const result = await client.from('profiles').select(common + ',allow_secretary_contact,share_photo_with_secretary').eq('id',id).maybeSingle()
        if (result.error?.code !== '42703') return result
        return client.from('profiles').select(common).eq('id',id).maybeSingle()
      })(),
      client.from('department_members').select('department_id,role,can_delete').eq('user_id', id),
    ]).then(([profile, assignments]) => {
      if (!active) return
      setContext({
        id, revision, profile: profile.data as Profile | null,
        assignments: (assignments.data ?? []) as Assignment[],
        failed: Boolean(profile.error || assignments.error || !profile.data),
      })
    }).catch(() => {
      if (active) setContext({ id, revision, profile: null, assignments: [], failed: true })
    })
    return () => { active = false }
  }, [id, revision])
  const current = context && id && context.id === id ? context : undefined
  return <Auth.Provider value={{
    session, profile: current?.profile ?? null, assignments: current?.assignments ?? [],
    loading: !authReady || Boolean(id && !current), failed: current?.failed ?? false,
    managementMode: current?.profile?.role !== 'admin' || managementId === id, toggleManagement: () => { if(current?.profile?.role === 'admin' && current.profile.status === 'approved') setManagementId(managementId === id ? null : id ?? null) }, recovery, refresh, clearRecovery: () => setRecovery(false),
  }}>{children}</Auth.Provider>
}

export function useAuth() {
  const auth = useContext(Auth)
  if (!auth) throw new Error('AuthProvider ausente')
  return auth
}

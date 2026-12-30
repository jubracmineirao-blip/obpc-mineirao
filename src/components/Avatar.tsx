import { useAuth } from '../auth/AuthProvider'

export function Avatar() {
  const { profile } = useAuth()
  const initials = (profile?.full_name.trim().split(/\s+/).filter(Boolean).slice(0,2).map((name) => name[0].toLocaleUpperCase('pt-BR')).join('')) || 'OB'
  return <span className="avatar" aria-hidden="true">
    {initials}
  </span>
}

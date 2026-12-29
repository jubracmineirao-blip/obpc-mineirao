import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useRows } from '../lib/data'
import { database, errorMessage } from '../lib/supabase'
import { Feedback } from './ui'

export function DepartmentRequest({ department }: { department: string }) {
  const auth = useAuth()
  const approved = auth.profile?.status === 'approved'
  const granted = auth.assignments.some((item) => item.department_id === department)
  const manager = approved && auth.managementMode && (auth.profile?.role === 'admin' || auth.assignments.some((item) => item.department_id === department && (item.role === 'leader' || item.role === 'vice')))
  const data = useRows(approved && !granted ? 'department_requests' : '', { eq:['department_id',department] })
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const pending = data.rows.some((row) => row.user_id === auth.profile?.id && row.status === 'pending')
  async function request() {
    setBusy(true)
    try {
      const { error } = await database().from('department_requests').insert({department_id:department})
      if (error && error.code !== '23505') throw error
      setMessage('Solicitação encaminhada à liderança.')
      data.refresh()
    } catch (error) { setMessage(errorMessage(error)) }
    finally { setBusy(false) }
  }
  if (!approved) return auth.session ? null : <Link className="text-button" to="/entrar">Entrar para solicitar participação</Link>
  return <div className="button-row">
    {manager && <a className="text-button" href="#gestao-departamento" onClick={() => { const panel = document.querySelector<HTMLDetailsElement>('#gestao-departamento'); if (panel) panel.open = true }}>Gerenciar solicitações</a>}
    {granted ? <Link className="text-button" to="/app/escalas">Consultar minhas escalas</Link> :
      <button className="button secondary" disabled={busy || pending || data.loading || !!data.error} onClick={() => void request()}>
        {pending ? 'Participação solicitada' : 'Solicitar participação'}
      </button>}
    {message && <Feedback error={message !== 'Solicitação encaminhada à liderança.'}>{message}</Feedback>}
    {data.error && <Feedback error>{data.error}</Feedback>}
  </div>
}

import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useRows } from '../lib/data'
import { database, errorMessage } from '../lib/supabase'
import { Feedback } from './ui'

export function Attendance({ field, id, showSummary = false }: { field: 'event_id' | 'rehearsal_id'; id: string; showSummary?: boolean }) {
  const { profile } = useAuth()
  const approved = profile?.status === 'approved'
  const data = useRows(approved ? 'event_attendance' : '', { eq: [field,id] })
  const existing = data.rows.find((row) => row.user_id === profile?.id)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text:string; error:boolean }>()
  if (!approved) return null
  async function respond(next: boolean) {
    setBusy(true)
    try {
      const table = database().from('event_attendance')
      const { error } = await (existing ? table.update({ attending: next }).eq('id',existing.id) : table.insert({ [field]:id, attending:next }))
      if (error) throw error
      setNotice({ text: next ? 'Presença confirmada.' : 'Ausência registrada.', error:false })
      data.refresh()
    } catch (error) { setNotice({ text:errorMessage(error), error:true }) }
    finally { setBusy(false) }
  }
  return <div className="stack">
    {field === 'rehearsal_id' ? <div className="stack">
      <p>Minha presença · {existing ? existing.attending ? 'Estarei presente' : 'Não poderei comparecer' : 'Ainda não confirmei'}</p>
      <div className="button-row"><button className="button secondary" disabled={busy || data.loading || !!data.error} onClick={() => void respond(true)}>Estarei presente</button>
      <button className="button secondary" disabled={busy || data.loading || !!data.error} onClick={() => void respond(false)}>Não poderei comparecer</button></div>
      {showSummary && <p>{data.rows.filter(row => row.attending).length} confirmaram · {data.rows.filter(row => row.attending === false).length} declararam ausência</p>}
    </div> : <button className="button secondary" disabled={busy || data.loading || !!data.error} onClick={() => void respond(!existing?.attending)}>
      {busy ? 'Salvando…' : existing?.attending ? 'Cancelar minha confirmação' : 'Confirmar presença'}
    </button>}
    {data.error && <Feedback error>{data.error}</Feedback>}
    {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
  </div>
}

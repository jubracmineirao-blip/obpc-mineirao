import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { database, errorMessage } from '../lib/supabase'
import { Feedback } from './ui'

export function CommunityRequest({ suggestion = false }: { suggestion?: boolean }) {
  const { profile } = useAuth()
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState<{ text:string; error:boolean }>()
  if (profile?.status !== 'approved') return suggestion ? null : <Link className="text-button" to="/entrar">Entrar para enviar uma solicitação privada</Link>
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setBusy(true)
    try {
      const { error } = await database().from('community_requests').insert({
        kind: suggestion ? 'suggestion' : data.get('kind'), body:String(data.get('body')).trim(),
      })
      if (error) throw error
      form.reset()
      setNotice({text:suggestion ? 'Sugestão enviada.':'Solicitação enviada à equipe responsável.',error:false})
    } catch (error) { setNotice({text:errorMessage(error),error:true}) }
    finally { setBusy(false) }
  }
  return <form className="stack" onSubmit={submit}>
    {suggestion ? <h3>Enviar uma sugestão</h3> : <label>Tipo de solicitação<select name="kind"><option value="volunteer">Interesse em voluntariado</option><option value="help">Solicitar auxílio</option></select></label>}
    <label>Mensagem<textarea name="body" maxLength={1500} rows={4} required /></label>
    <small>Informe apenas o necessário. A mensagem será encaminhada à equipe autorizada.</small>
    <button className="button primary" disabled={busy}>{busy ? 'Enviando…' : 'Enviar'}</button>
    {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
  </form>
}

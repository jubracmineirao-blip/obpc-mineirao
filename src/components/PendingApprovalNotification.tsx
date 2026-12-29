import { useState } from 'react'
import { Feedback } from './ui'
import { enablePush, pushAvailable } from '../lib/push'
import { errorMessage } from '../lib/supabase'

export function PendingApprovalNotification() {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error: boolean }>()

  if (!pushAvailable()) return <section className="panel stack">
    <h2>Aviso de aprovação</h2>
    <p>Este navegador ou dispositivo não está pronto para receber notificações.</p>
  </section>

  async function activate() {
    if (busy) return
    setBusy(true)
    setNotice(undefined)
    try {
      await enablePush()
      setNotice({ text: 'Aviso de aprova\u00e7\u00e3o ativado neste dispositivo.', error: false })
    } catch (error) {
      setNotice({ text: errorMessage(error), error: true })
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel stack">
    <h2>Aviso de aprovação</h2>
    <p>Ative as notificações neste dispositivo para receber o aviso quando os gestores concluírem sua solicitação.</p>
    <button type="button" className="button primary" disabled={busy} onClick={() => void activate()}>
      {busy ? 'Ativando...' : 'Ativar notifica\u00e7\u00e3o de aprova\u00e7\u00e3o'}
    </button>
    {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
  </section>
}

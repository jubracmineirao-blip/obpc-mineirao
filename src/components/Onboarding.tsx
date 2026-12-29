import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { database } from '../lib/supabase'
import { Modal } from './Modal'
import { PreferenceOptions } from './PreferenceOptions'

export function FirstRunPreferences({ onContinue }: { onContinue: () => void }) {
  useEffect(() => { window.obpcPreferences.set('font','standard') }, [])
  return <main className="first-run-preferences">
    <section className="first-run-card stack">
      <p className="eyebrow">Antes de começar</p>
      <h1>Personalize o aplicativo</h1>
      <p>Escolha o tema e o tamanho do texto da Bíblia. O tamanho geral começa no padrão e pode ser alterado depois em Configurações.</p>
      <div className="settings-grid"><PreferenceOptions onboarding /></div>
      <button type="button" className="button gold" onClick={onContinue}>Continuar</button>
    </section>
  </main>
}

export function Onboarding() {
  const auth = useAuth()
  const profile = auth.profile
  const [shown,setShown] = useState('')
  const key = profile ? 'obpc-onboarding:' + profile.id : ''
  useEffect(() => {
    if (!profile || auth.recovery || profile.onboarding_completed_at || !['approved','pending'].includes(profile.status)) return
    try { if (localStorage.getItem(key)) return } catch {}
    setShown(key)
  },[key,profile,auth.recovery])
  if (!profile || shown !== key) return null

  function dismiss() {
    setShown('')
    try { localStorage.setItem(key,'seen') } catch {}
    void Promise.resolve(database().rpc('complete_onboarding')).then(({ error }) => { if (!error) auth.refresh() }).catch(() => undefined)
  }

  return <Modal title="Personalize seu aplicativo" onClose={dismiss}>
    <p>Escolha como prefere usar o aplicativo. Você pode mudar isso em Configurações.</p>
    <div className="settings-grid home-section"><PreferenceOptions onboarding /></div>
    <div className="button-row home-section">
      <button type="button" className="button gold" onClick={dismiss}>Continuar</button>
      <button type="button" className="button secondary" onClick={dismiss}>Configurar depois</button>
    </div>
  </Modal>
}

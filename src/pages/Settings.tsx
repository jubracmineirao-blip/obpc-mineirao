import { SuggestionWhatsApp } from '../components/SuggestionWhatsApp'
import { Notifications } from '../components/NotificationCenter'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { External, PageHeading } from '../components/ui'
import { CommunityRequest } from '../components/CommunityRequest'
import { WhatsAppLink } from '../components/PublicSocial'
import { useRows } from '../lib/data'
import { PreferenceOptions } from '../components/PreferenceOptions'

export function Settings() {
  const { session, profile } = useAuth()
  const church = useRows('church_settings', { limit: 1 }).rows[0]
  return <>
    <PageHeading title="Configurações" />
    <div className="settings-grid settings-page-grid">
      <PreferenceOptions />
      <section className="panel stack">
        <h2>Conta</h2>
        {!session && <Link className="text-button" to="/entrar">Entrar</Link>}
        {session && <Link className="text-button" to="/app/perfil">Meu perfil e sessões</Link>}
        
        {profile?.status === 'approved' && <Link className="text-button" to="/app/notificacoes">Notificações</Link>}
      </section>
      <section className="panel stack">
        <h2>Privacidade e suporte</h2>
        <External url={church?.privacy_url}>Política de privacidade</External>
        <External url={church?.terms_url}>Termos de uso</External>

        <Link className="text-button" to="/app/redes-sociais">Contatos da igreja</Link>
        <SuggestionWhatsApp />
        <small>OBPC Vila Mineirão · versão 2.0</small>
      </section>
    </div>
    
  </>
}



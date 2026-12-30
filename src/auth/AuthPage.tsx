import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, LockKeyhole } from 'lucide-react'
import { database, errorMessage } from '../lib/supabase'
import { Feedback } from '../components/ui'
import { useAuth } from './AuthProvider'

type Mode = 'login' | 'login-antigo' | 'cadastro' | 'recuperar' | 'nova-senha'
const titles: Record<Mode, string> = { login: 'Área do membro', 'login-antigo': 'Conta antiga / gestão', cadastro: 'Solicitar acesso', recuperar: 'Recuperar senha', 'nova-senha': 'Definir nova senha' }

export function AuthPage({ mode }: { mode: Mode }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const [feedback, setFeedback] = useState({ message: '', error: false })
  const [busy, setBusy] = useState(false)
  // A pending member may still have a session from the access request. Keep
  // the login form available so they can sign into another approved account.
  if (auth.session && !auth.recovery && !busy && mode === 'login' && auth.profile?.status === 'approved') return <Navigate to="/app" replace />
  if (['cadastro','recuperar'].includes(mode) && auth.session && !auth.recovery && !busy && !(mode === 'cadastro' && auth.session.user.is_anonymous)) return <Navigate to="/app" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const entries = new FormData(event.currentTarget)
    const email = String(entries.get('email') ?? '').trim()
    const password = String(entries.get('password') ?? '')
    const client = () => database().auth
    setFeedback({ message: '', error: false })
    setBusy(true)
    try {
      if (mode === 'cadastro' || mode === 'login') {
        const fullName = String(entries.get('full_name') ?? '').trim().replace(/\s+/g, ' ')
        const birthDate = String(entries.get('birth_date') ?? '')
        if (mode === 'cadastro' && (fullName.length < 3 || fullName.length > 140)) throw new Error('Informe seu nome completo.')
        if (mode === 'login' && (fullName.length < 3 || fullName.length > 140)) throw new Error('Informe seu nome completo.')
        if (mode === 'cadastro' && (!birthDate || birthDate > new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()))) throw new Error('Informe uma data de nascimento válida.')
        const result = await database().functions.invoke<{ access_token: string; refresh_token: string }>('obpc-member-auth', {
          body: { action: mode === 'cadastro' ? 'register' : 'login', full_name: fullName, password, ...(mode === 'cadastro' ? { birth_date: birthDate } : {}) },
        })
        if (result.error) {
          const response = (result.error as { context?: unknown }).context
          if (response instanceof Response) {
            const body = await response.clone().json().catch(() => null) as { error?: unknown } | null
            if (typeof body?.error === 'string' && body.error.trim()) throw new Error(body.error)
          }
          throw new Error(mode === 'login' ? 'Nome ou senha incorretos. Confira os dados e tente novamente.' : 'Não foi possível enviar a solicitação. Confira os dados e tente novamente.')
        }
        if (!result.data?.access_token || !result.data?.refresh_token) throw new Error('Não foi possível iniciar seu acesso. Tente novamente.')
        const { error } = await client().setSession({ access_token: result.data.access_token, refresh_token: result.data.refresh_token })
        if (error) throw error
        auth.refresh()
        navigate('/app')
      }
      if (mode === 'login-antigo') {
        const { error } = await client().signInWithPassword({ email, password })
        if (error) throw error
        navigate('/app')
      }
      if (mode === 'recuperar') {
        const { error } = await client().resetPasswordForEmail(email, { redirectTo: location.origin + '/nova-senha' })
        if (error) throw error
        setFeedback({ message: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.', error: false })
      }
      if (mode === 'nova-senha') {
        if (!auth.recovery) return
        const { error } = await client().updateUser({ password })
        if (error) throw error
        auth.clearRecovery()
        navigate('/app')
      }
    } catch (error) {
      setFeedback({ message: errorMessage(error), error: true })
    } finally { setBusy(false) }
  }

  const available = mode !== 'nova-senha' || auth.recovery
  return <main className="auth-page">
    <Link to="/" className="text-button"><ArrowLeft size={16} /> Voltar ao início</Link>
    <div className="auth-card">
      <span className="tile-icon"><LockKeyhole size={22} /></span><h1>{titles[mode]}</h1>
      {mode === 'login' && <p>Entre com seu nome completo e senha.</p>}
      {mode === 'login-antigo' && <p>Use esta opção somente para uma conta que já existia, como a conta da gestão.</p>}
      {mode === 'cadastro' && <p>Informe seus dados e aguarde a aprovação da gestão. Seu acesso será liberado depois da análise.</p>}
      {mode === 'recuperar' && <p>Informe o e-mail usado no seu cadastro.</p>}
      {!available && <Feedback>{auth.loading ? 'Validando o link…' : 'Abra o link de recuperação enviado para o seu e-mail.'}</Feedback>}
      {available && (mode === 'login' || mode === 'cadastro' || mode === 'login-antigo' || mode === 'recuperar' || mode === 'nova-senha') && <form onSubmit={submit} className="stack">
        {(mode === 'login' || mode === 'cadastro') && <label>Nome completo<input name="full_name" autoComplete="name" minLength={3} maxLength={140} required /></label>}
        {mode === 'cadastro' && <label>Data de nascimento<input name="birth_date" type="date" autoComplete="bday" max={new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())} required /></label>}
        {(mode === 'login-antigo' || mode === 'recuperar') && <label>E-mail<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
        {(mode === 'login' || mode === 'cadastro' || mode === 'login-antigo' || mode === 'nova-senha') && <label>Senha<input name="password" type="text" autoComplete={mode === 'login-antigo' || mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'cadastro' ? 8 : mode === 'login-antigo' ? 1 : 8} maxLength={72} required /></label>}
        <button className="button primary" disabled={busy}>{busy ? 'Aguarde…' : { login: 'Entrar', 'login-antigo': 'Entrar', cadastro: 'Solicitar acesso', recuperar: 'Enviar link', 'nova-senha': 'Salvar senha' }[mode]}<ArrowRight size={17} /></button>
      </form>}
      {feedback.message && <Feedback error={feedback.error}>{feedback.message}</Feedback>}
      <nav className="auth-links" aria-label="Opções de acesso">
        {mode === 'login' ? <Link to="/cadastro">Solicitar acesso</Link> : mode === 'login-antigo' ? <Link to="/recuperar">Esqueci minha senha</Link> : mode === 'cadastro' ? <Link to="/entrar">Voltar ao login</Link> : mode === 'recuperar' || mode === 'nova-senha' ? <Link to="/entrar">Voltar ao login</Link> : null}
      </nav>
    </div>
  </main>
}

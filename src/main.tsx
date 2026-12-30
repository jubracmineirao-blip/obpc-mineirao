import {Publication} from './pages/Publication'
import { lazy, StrictMode, Suspense, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { PendingApprovalNotification } from './components/PendingApprovalNotification'
import { FirstRunPreferences } from './components/Onboarding'
import { AuthPage } from './auth/AuthPage'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { Layout, MemberGate } from './components/Layout'
import { Feedback, PageHeading } from './components/ui'
import { Home, Welcome } from './pages/Home'
import { Agenda, Album, Contributions, Live, Social } from './pages/PublicPages'
import { Department, Departments, Notifications, Prayer, Schedules, Worship } from './pages/MemberPages'
import { Settings } from './pages/Settings'
import { FavoritesProvider } from './components/Favorites'
import { Search } from './pages/Search'
import { EventDetails } from './pages/Agenda'
import { VerseArchive } from './pages/Verses'
import { ServicesAgenda } from './pages/ServicesAgenda'
import { NotificationProvider } from './components/NotificationCenter'
import { SocialNetworks } from './pages/SocialNetworks'
import { CompleteProfile } from './pages/CompleteProfile'
import './styles.css'
import './first-run.css'
const backendUrl = import.meta.env.VITE_SUPABASE_URL

if (backendUrl) {
  const link = document.createElement('link')
  link.rel = 'preconnect'
  link.href = new URL(backendUrl).origin
  link.crossOrigin = 'anonymous'
  document.head.append(link)
}

function SessionLoading({message}:{message:string}){return <main className="session-loading-page"><section className="session-loading-card" role="status" aria-live="polite" aria-busy="true"><img src="/icons/obpc-app-original.png" alt="OBPC Vila Mineirão"/><span className="session-loading-spinner" aria-hidden="true"/><div><strong>Preparando seu acesso</strong><p>{message}</p></div></section></main>}
function EntryRoute(){const auth=useAuth(),location=useLocation();const [firstRun,setFirstRun]=useState(()=>{try{return localStorage.getItem('obpc-first-run-preferences-v1')!=='done'}catch{return true}});if(auth.loading)return <SessionLoading message="Conferindo sua sessão com segurança."/>;if(auth.session&&auth.profile?.status==='approved'&&location.pathname==='/')return <Navigate to='/app' replace/>;if(auth.session&&location.pathname==='/entrar')return <Navigate to='/app' replace/>;if((!auth.session||auth.session.user.is_anonymous)&&firstRun)return <FirstRunPreferences onContinue={()=>{try{localStorage.setItem('obpc-first-run-preferences-v1','done')}catch{}setFirstRun(false)}}/>;return <Welcome/>}
function MemberAccess() {
  return <main className="auth-page">
    <Link to="/" className="text-button">{'Voltar ao in\u00edcio'}</Link>
    <section className="auth-card stack">
      <h1>{'\u00c1rea do membro'}</h1>
      <p>Entre com seu nome completo e senha. Se ainda não tem cadastro, solicite acesso à gestão.</p>
      <Link className="button primary" to="/entrar">Entrar</Link>
      <Link className="button secondary" to="/cadastro">Solicitar acesso</Link>
    </section>
  </main>
}

function AppAccessGate() {
  const auth = useAuth()
  const location = useLocation()
  if (auth.loading) return <SessionLoading message="Verificando sua solicitação de acesso." />
  if (!auth.session) return <Navigate to="/acesso" replace />
  if (!auth.profile) return <main className="auth-page"><section className="auth-card stack"><h1>Não foi possível localizar seu cadastro</h1><p>Volte à Área do membro e solicite o acesso novamente.</p><Link className="button primary" to="/acesso">Voltar à Área do membro</Link></section></main>
  if (auth.profile.status === 'pending') return <main className="auth-page"><section className="auth-card stack"><h1>Aguardando aprovação</h1><p>Sua solicitação foi recebida. Você poderá usar o aplicativo depois que a gestão aprovar seu cadastro.</p><PendingApprovalNotification /><button className="button secondary" onClick={auth.refresh}>Atualizar situação</button><Link className="button secondary" to="/">Voltar à tela inicial</Link></section></main>
  if (auth.profile.status === 'rejected' || auth.profile.status === 'blocked') return <main className="auth-page"><section className="auth-card stack"><h1>Acesso indisponível</h1><p>{auth.profile.status === 'blocked' ? 'Seu acesso está suspenso. Fale com a gestão da igreja.' : 'Sua solicitação não foi aprovada. Fale com a gestão da igreja.'}</p></section></main>
  if (auth.profile.status !== 'approved') return <main className="auth-page"><Feedback error>Não foi possível confirmar sua aprovação.</Feedback></main>
  if ((!auth.profile.birth_date || !auth.profile.phone || !auth.profile.gender) && location.pathname !== '/completar-perfil') return <Navigate to="/completar-perfil" replace />
  return <Layout />
}

const Admin = lazy(() => import('./admin/Admin').then(({Admin}) => ({default:Admin})))
const Profile = lazy(() => import('./pages/Profile').then(({Profile}) => ({default:Profile})))

const root = document.querySelector('#root')
if (!root) throw new Error('Elemento principal ausente')
createRoot(root).render(<StrictMode><BrowserRouter><AuthProvider><FavoritesProvider><NotificationProvider><Routes>
  <Route path="/" element={<EntryRoute />} />
  <Route path="/acesso" element={<MemberAccess />} />
  <Route path="/entrar" element={<AuthPage key="login" mode="login" />} />
  <Route path="/entrar-antigo" element={<Navigate to="/entrar" replace />} />
  <Route path="/cadastro" element={<AuthPage key="cadastro" mode="cadastro" />} />
  <Route path="/recuperar" element={<AuthPage key="recuperar" mode="recuperar" />} />
  <Route path="/nova-senha" element={<AuthPage key="nova-senha" mode="nova-senha" />} />
  <Route path="/completar-perfil" element={<CompleteProfile />} />
  <Route path="/app" element={<AppAccessGate />}>
    <Route index element={<Home />} />
    <Route path="igreja" element={<Navigate to="/app" replace />} />
    <Route path="departamentos" element={<Departments />} />
    <Route path="departamentos/:id" element={<Department />} />
    <Route path="agenda" element={<Navigate to="/app/cultos-e-agenda" replace />} />
    <Route path="cultos-e-agenda" element={<ServicesAgenda />} />
    <Route path="redes-sociais" element={<SocialNetworks />} />
    <Route path="agenda/:id" element={<EventDetails />} />
    <Route path="avisos" element={<Navigate to="/app" replace />} />
    <Route path="acao-social" element={<Social />} />
    <Route path="contribuicoes" element={<Contributions />} />
    <Route path="ao-vivo" element={<Navigate to="/app" replace />} />
    <Route path="galeria" element={<Navigate to="/app" replace />} />
    <Route path="galeria/:id" element={<Album />} />
    <Route path="versiculo" element={<VerseArchive />} />
    <Route path="configuracoes" element={<Settings />} />
    <Route path="perfil" element={<Suspense fallback={<Feedback>Carregando perfilâ€¦</Feedback>}><Profile /></Suspense>} />
    <Route path="pesquisa" element={<Search />} />
    <Route element={<MemberGate />}>
      <Route path="louvor" element={<Worship />} />
      <Route path="oracao" element={<Navigate to="/app/acao-social#oracao" replace />} />
      <Route path="escalas" element={<Schedules />} />
      <Route path="favoritos" element={<Navigate to="/app/notificacoes#favoritos" replace />} />
      <Route path="conteudos/:table/:id" element={<Publication/>}/><Route path="notificacoes" element={<Notifications />} />
      <Route path="painel" element={<Suspense fallback={<Feedback>Carregando painelâ€¦</Feedback>}><Admin /></Suspense>} />
      <Route path="painel/:module" element={<Suspense fallback={<Feedback>Carregando painelâ€¦</Feedback>}><Admin /></Suspense>} />
    </Route>
    <Route path="*" element={<><PageHeading title="Página não encontrada" /><Link className="button primary" to="/app">Voltar para o início</Link></>} />
  </Route>
  <Route path="*" element={<Navigate to="/" replace />} />
</Routes></NotificationProvider></FavoritesProvider></AuthProvider></BrowserRouter></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller)
    let reloaded = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) {
        reloaded = true
        window.location.reload()
      }
    })
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch(() => console.warn('PWA update check failed.'))
  })
}



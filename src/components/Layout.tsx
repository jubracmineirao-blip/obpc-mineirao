import { Bell, BookOpen, CalendarDays, Church, Grid2X2, HandHeart, HeartHandshake, House, Images, ListChecks, Menu, Music2, PanelLeftClose, PanelLeftOpen, Radio, Search, Heart, Settings as SettingsIcon, Shield, Users, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useRows, value } from '../lib/data'
import { Feedback, Image } from './ui'
import { Connectivity } from './Connectivity'
import { Avatar } from './Avatar'
import { PageBoundary } from './PageBoundary'

export const links = [
  { to: '/app', label: 'Início', icon: House, end: true },
  { to: '/app/redes-sociais', label: 'Redes Sociais', icon: Heart },
  { to: '/app/cultos-e-agenda', label: 'Cultos e Agenda', icon: CalendarDays },
  { to: '/app/departamentos', label: 'Departamentos', icon: Users },
  { to: '/app/louvor', label: 'Ensaios', icon: Music2, member: true },
  { to: '/app/acao-social', label: 'Ação Social', icon: HeartHandshake },
  { to: '/app/versiculo', label: 'Bíblia', icon: BookOpen },
  { to: '/app/contribuicoes', label: 'Contribuições', icon: HandHeart },
  { to: '/app/notificacoes', label: 'Notificações', icon: Bell, member: true },
  { to: '/app/configuracoes', label: 'Configurações', icon: SettingsIcon },
]

export function ChurchBrand({ light = false }: { light?: boolean }) {
  const settings = useRows('church_settings', { limit: 1 })
  const logo = value(settings.rows[0],'circular_logo_url')
  return <Link to="/app" className={'church-brand' + (light ? ' brand-light' : '')} aria-label="OBPC Vila Mineirão, Início">
    <Image url={logo || '/icons/acervo/0-0.png'} alt="" className={'brand-logo' + ''} eager />
    <span><strong>OBPC Vila Mineirão</strong></span>
  </Link>
}

export function Layout() {
  const { profile, assignments, managementMode, toggleManagement } = useAuth()
  const departments = useRows('departments')
  const central = profile?.status === 'approved' && (profile.role === 'admin' || assignments.some(a => a.role !== 'member' && departments.rows.some(d => d.id === a.department_id && (d.is_worship || ['Mídia','Mídias'].includes(value(d,'title'))))))
  const approved = profile?.status === 'approved'
  const manager = managementMode && approved && (profile.role === 'admin' || profile.prayer_access || assignments.some(a => a.role !== 'member'))
  const [drawer, setDrawer] = useState(false)
  const [compact, setCompact] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!drawer) return
    dialog.current?.showModal()
    const desktop = window.matchMedia('(min-width: 791px)')
    const closeOnDesktop = (event: MediaQueryListEvent) => { if (event.matches) setDrawer(false) }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [drawer])
  const [notice, setNotice] = useState('')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  const available = links.filter((item) => (!item.member || approved))
  const primary = [{to:'/app',label:'Início',icon:House,end:true},{to:'/app/contribuicoes',label:'Contribuições',icon:Heart,end:false},{to:'/app/versiculo',label:'Bíblia',icon:BookOpen,end:false},{to:'/app/configuracoes',label:'Configurações',icon:SettingsIcon,end:false}]
  const nav = <>{approved && profile.role === "admin" && <button className="button secondary mode-switch" aria-pressed={managementMode} onClick={()=>{toggleManagement();setDrawer(false);if(managementMode && pathname.startsWith("/app/painel"))navigate("/app")}}>{managementMode ? "MEMBRO" : "GESTOR"}</button>}{available.map(({ to, icon: Icon, label, end }) => <NavLink end={end} key={to} to={to} aria-label={label} title={compact ? label : undefined} onClick={() => setDrawer(false)}><Icon size={19} aria-hidden="true" /><span className="sidebar-link-label">{label}</span></NavLink>)}
    {manager && <NavLink to="/app/painel" aria-label="Painel de gestão" title={compact ? 'Painel de gestão' : undefined} onClick={() => setDrawer(false)}><Shield size={19} aria-hidden="true" /> <span className="sidebar-link-label">Painel de gestão</span></NavLink>}</>
  return <div className={'app-shell' + (compact ? ' sidebar-compact' : '')}>
    <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>
    <aside className="desktop-sidebar"><button type="button" className="icon-button sidebar-toggle" aria-expanded={!compact} aria-label={compact ? 'Expandir menu' : 'Recolher menu'} onClick={() => setCompact(!compact)}>
      {compact ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
    </button><ChurchBrand /><nav aria-label="Menu principal">{nav}</nav><div className="sidebar-bottom">Sorocaba, SP</div></aside>
    <div className="workspace">
      <header className="app-bar">
        <button type="button" className="icon-button mobile-menu" onClick={() => setDrawer(true)} aria-label="Abrir menu"><Menu size={23} /></button>
        <div className="bar-actions">
          <Link className="header-search" to="/app/pesquisa" aria-label="Pesquisar"><Search size={20} aria-hidden="true" /><span>Buscar</span></Link>
          {profile && <Link className="icon-button header-avatar" aria-label="Meu perfil" to="/app/perfil"><Avatar /></Link>}
        </div>
      </header>
      <main id="conteudo" className="content">
        <Connectivity />
        <div className="page-enter" key={pathname}><PageBoundary><Outlet /></PageBoundary></div>
      </main>
      <footer className="footer"><span>OBPC Vila Mineirão · Sorocaba, SP</span></footer>
    </div>
    <nav className="mobile-bottom" aria-label="Navegação rápida">{primary.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} aria-label={label} title={label}><Icon size={23} aria-hidden="true" /></NavLink>)}

    </nav>
    {drawer && <dialog ref={dialog} className="drawer-overlay" aria-label="Menu"
      onCancel={(event) => { event.preventDefault(); setDrawer(false) }}
      onClick={(event) => { if (event.target === event.currentTarget) setDrawer(false) }}>
      <section className="drawer">
        <header><ChurchBrand /><button className="icon-button" autoFocus onClick={() => setDrawer(false)} aria-label="Fechar menu"><X size={23} /></button></header>
        <nav aria-label="Menu principal">{nav}</nav>
      </section>
    </dialog>}
  </div>
}

export function MemberGate() {
  const auth = useAuth()
  if (auth.loading) return <Feedback>Verificando seu cadastro…</Feedback>
  if (auth.failed) return <Feedback error>Não foi possível verificar o cadastro. <button className="text-button" onClick={auth.refresh}>Tentar novamente</button></Feedback>
  if (!auth.session) return <Navigate to="/entrar" replace />
  if (auth.profile?.status !== 'approved') return <Feedback>O acesso a esta área depende da aprovação do seu cadastro.</Feedback>
  return <Outlet />
}

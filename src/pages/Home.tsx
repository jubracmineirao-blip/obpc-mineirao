import { ArrowRight, ArrowUpRight, Bell, CalendarDays, Church, Clock3, HeartHandshake, MapPin, Music2, Radio, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Pencil } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { HomeBanners } from '../components/HomeBanners'
import { SocialLinks } from '../components/PublicSocial'
import { Onboarding } from '../components/Onboarding'
import { useActiveCampaigns } from './Social'
import { LiveStatus } from './Live'
import { useChurchClock } from '../lib/church-clock'
import { useUpcoming } from '../lib/upcoming'
import { useAuth } from '../auth/AuthProvider'
import { Collection, External, Feedback, Image, SectionHeading } from '../components/ui'
import { useRows, value } from '../lib/data'
import { dayGreeting, greeting } from '../lib/profile'
import { formatDate } from '../lib/format'
import { bibleCredit, bibleLicense, useDailyVerse } from '../lib/daily-verse'
import { HomePhotoGallery } from '../components/HomePhotoGallery'
import { PendingApprovalNotification } from '../components/PendingApprovalNotification'

const shortcuts = [
  { label: 'Cultos e Agenda', to: 'cultos-e-agenda', icon: CalendarDays },
  { label: 'Departamentos', to: 'departamentos', icon: Users },
  { label: 'Cultos ao Vivo', to: 'ao-vivo', icon: Radio },
  { label: 'Ação Social', to: 'acao-social', icon: HeartHandshake },
  { label: 'Ensaios', to: 'louvor', icon: Music2, member: true },
]
const days = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export function Welcome() {
  const { recovery } = useAuth()
  if (recovery) return <Navigate to="/nova-senha" replace />
  return <main className="welcome">
    <section className="welcome-content">
      <Image url="/icons/acervo/0-0.png" className="welcome-logo" alt="Logo oficial da OBPC Vila Mineirão" eager />
      <h1 aria-label="Boas-vindas à nossa igreja!"><span>Boas-vindas</span><em>À nossa igreja!</em></h1>
      <p className="welcome-description">Venha fazer parte!</p>
      <div className="welcome-actions">
        <Link className="button gold" to="/acesso">Sou membro <ArrowRight size={20} aria-hidden="true" /></Link>
      </div>
      <p className="location-label">Uma igreja para amar, servir e transformar vidas.</p>
    </section>
  </main>
}

export function ServiceTimes({ showNext = true }: {showNext?:boolean} = {}) {
  const times = useRows('service_times', { order: 'weekday', ascending: true, cachePublic: true })
  const { now,today } = useChurchClock()
  const { nextService:next } = useUpcoming(today,now)
  const upcoming = next ? { date:new Date(value(next,'starts_at')) } : null
  const minutes = upcoming ? Math.max(0,Math.ceil((upcoming.date.getTime() - now) / 60000)) : 0
  const until = minutes >= 1440 ? Math.floor(minutes/1440) + ' d ' + Math.floor(minutes%1440/60) + ' h' : minutes >= 60 ? Math.floor(minutes/60) + ' h ' + minutes%60 + ' min' : minutes + ' min'
  return <>
    {showNext && upcoming && <p className="next-service"><Clock3 size={20} aria-hidden="true" /><span><small>Próximo culto</small><strong>{formatDate(upcoming.date.toISOString(), true)}</strong><small>Começa em {until}</small></span></p>}
    <Collection data={times} empty="Os horários serão publicados aqui."><div className="service-list service-time-cards">{times.rows.map((row) => <div className="service-time-card" key={row.id}><span>{days[Number(row.weekday)]}</span><strong>{value(row, 'service_time').slice(0, 5)}</strong></div>)}</div></Collection>
  </>
}

export function Verse({ compact = false }: { compact?: boolean }) {
  const verse = useDailyVerse()
  const row = verse.rows[0]
  const body = value(row, 'body')
  const reference = value(row, 'reference')
  return <section className={'verse' + (compact ? ' compact-verse' : '')}>
    <h2>Versículo do dia</h2>
    <Collection data={verse} empty="O versículo de hoje ainda não foi publicado.">
      <blockquote>{body}</blockquote><p>{reference}</p>
      {row?.daily_position ? <External url={bibleLicense}>{bibleCredit}</External> : null}
      {compact ? <Link className="text-button" to="/app/versiculo">Ver versículos</Link> : null}
    </Collection>
  </section>
}

export function Home() {
  const { hash } = useLocation()
  const auth = useAuth()
  const approved = auth.profile?.status === 'approved'
  const settings = useRows('church_settings', { limit: 1 })
  const [cachedPastorsImage] = useState(() => { try { return localStorage.getItem('obpc-pastors-image-url-v1') || '' } catch { return '' } })
  const pastors = useRows('pastors', { order:'position',ascending:true,cachePublic:true })
  const info = settings.rows[0]
  const livePastorsImage = value(info,'pastors_image_url')
  const pastorsImageUrl = settings.loading || settings.error ? cachedPastorsImage : livePastorsImage
  useEffect(() => {
    if (settings.loading || settings.error) return
    try { if (livePastorsImage) localStorage.setItem('obpc-pastors-image-url-v1', livePastorsImage); else localStorage.removeItem('obpc-pastors-image-url-v1') } catch {}
  }, [settings.loading, settings.error, livePastorsImage])
  const address = value(info,'address')
  useEffect(() => {
    if (hash === '#calendario') document.getElementById('calendario')?.scrollIntoView()
  },[hash,address])
  const banner = value(info, 'banner_url')
  const status = auth.profile?.status
  const statusText = status === 'blocked' ? 'Seu acesso está bloqueado.' : status === 'rejected' ? 'Seu cadastro não foi aprovado. Entre em contato com a igreja.' : 'Seu cadastro aguarda aprovação da igreja.'
  return <>
    <Onboarding />
    {approved && auth.profile && (!auth.profile.birth_date || !auth.profile.phone || !auth.profile.avatar_path) && <section className="panel"><p>Se quiser, complete seus dados de perfil.</p><Link className="text-button" to="/app/perfil">Atualizar meu perfil</Link></section>}
    <header className="home-intro"><div><p>{dayGreeting()}</p><h1>{approved ? greeting(auth.profile?.full_name,auth.profile?.gender) : <span aria-label="Boas-vindas à nossa igreja!"><span>Boas-vindas</span><br/><span>À nossa igreja!</span></span>}</h1></div></header>
    {auth.session && !approved && <Feedback>{auth.loading ? 'Verificando seu cadastro…' : auth.failed ? 'Não foi possível verificar o cadastro.' : statusText}
      {!auth.loading && <button className="text-button" onClick={auth.refresh}>Atualizar situação</button>}</Feedback>}
    {auth.profile?.status === 'pending' && <PendingApprovalNotification />}
    <LiveStatus />
    <div className="home-main-logo">
      <HomeBanners fallback={banner} />

    </div>
    <section className="home-section"><SectionHeading action={auth.managementMode && auth.profile?.role === "admin" && approved ? <Link className="button secondary" to="/app/painel/pastors">Gerenciar pastores e fotografias</Link> : undefined}>Pastores</SectionHeading><Collection data={pastors} empty="A apresentação dos pastores será publicada aqui.">{pastorsImageUrl ? <Image url={pastorsImageUrl} className="pastors-photo" alt="Pastores Mário Sérgio e Miriam" eager /> : null}<div className="cards pastors-cards">{pastors.rows.map((person) => <article className="panel" key={person.id}>{person.image_url ? <Image url={person.image_url} className="pastor-portrait" alt={value(person,"name")} /> : null}<h3>{value(person, 'name')}</h3><p>{value(person, 'title')}</p><p className="prose-text">{value(person, 'description')}</p></article>)}</div></Collection></section>
    <HomePhotoGallery />
  </>
}

import {PublishVideo,DepartmentVideos} from '../components/WorshipVideos'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, ChevronLeft, Search, X } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { SongPractice } from '../components/WorshipTools'
import { Attendance } from '../components/Attendance'
import { DepartmentRequest } from '../components/DepartmentRequest'
import { EventSetlists } from '../components/EventSetlists'
import { FavoriteButton } from '../components/Favorites'
import { DepartmentDetails, InlineManagement, useManagement } from '../components/InlineManagement'
import { ActivatePlaylist, WorshipPlaylist } from '../components/WorshipPlaylist'
import { useAuth } from '../auth/AuthProvider'
import { MemberPhoto } from '../admin/MemberPhoto'
import { socialWhatsApp } from '../lib/social-contact'
import { Collection, External, Feedback, Image, PageHeading, Player, SectionHeading } from '../components/ui'
import { departmentImage, departmentName } from '../lib/department-images'
import { useRows, value } from '../lib/data'
import { formatDate } from '../lib/format'
import { database, errorMessage } from '../lib/supabase'
import { AnnouncementList, DepartmentEvents, Gallery } from './PublicPages'

export function Departments() {
  const auth = useAuth()
  const departments = useRows('departments', { order: 'title', ascending: true })
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const normalizedQuery = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim()
  const visibleDepartments = departments.rows.filter((row) => departmentName(row).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').includes(normalizedQuery))
  return <><div className="department-directory-top"><PageHeading title="Departamentos" /><button type="button" className="icon-button" aria-label={searchOpen ? 'Fechar busca de departamentos' : 'Buscar departamentos'} title="Buscar departamentos" aria-expanded={searchOpen} onClick={() => { setSearchOpen(!searchOpen); if (searchOpen) setQuery('') }}>{searchOpen ? <X size={22} /> : <Search size={22} />}</button></div>{searchOpen && <label className="department-search-field"><span className="sr-only">Pesquisar departamento pelo nome</span><Search size={19} aria-hidden="true" /><input autoFocus type="search" placeholder="Pesquisar departamento..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>}<InlineManagement tables={['departments']} title="Editar logos dos departamentos" /><Collection data={departments} empty="Nenhum departamento disponível.">
    {visibleDepartments.length ? <div className="logo-grid">{visibleDepartments.map((row,index) => <Link className="logo-tile" aria-label={departmentName(row)} key={row.id} to={'/app/departamentos/' + row.id}>
      {departmentImage(row) ? <Image url={departmentImage(row)} className="department-logo" alt={departmentName(row)} eager /> : <span>{departmentName(row)}</span>}
    </Link>)}</div> : <div className="empty">Nenhum departamento encontrado.</div>}
  </Collection></>
}

type DirectoryEntry = { user_id: string; full_name: string; role: string; avatar_path?: string | null }
export function Department() {
  const { id = '' } = useParams()
  const { admin } = useManagement(id)
  const auth = useAuth()
  const departments = useRows('departments', { eq: ['id', id], limit: 1 })
  const churchSettings = useRows('church_settings', { limit: 1, cachePublic: true })
  const [directory, setDirectory] = useState<{ id: string; people: DirectoryEntry[]; error: string }>()
  const canSeeDirectory = auth.profile?.status === 'approved' && (auth.profile.role === 'admin' || auth.assignments.some((item) => item.department_id === id))
  useEffect(() => {
    if (!canSeeDirectory || !id) return
    let active = true
    void database().rpc('department_directory_with_photos', { dept: id }).then(async ({ data, error }) => {
      if (error) {
        const fallback = await database().rpc('department_directory', { dept: id })
        if (active) setDirectory({ id, people: (fallback.data ?? []) as DirectoryEntry[], error: fallback.error ? errorMessage(fallback.error) : '' })
        return
      }
      if (active) setDirectory({ id, people: (data ?? []) as DirectoryEntry[], error: '' })
    }, (error: unknown) => { if (active) setDirectory({ id, people: [], error: errorMessage(error) }) })
    return () => { active = false }
  }, [id, canSeeDirectory])
  const people = canSeeDirectory && directory?.id === id ? directory.people : []
  const row = departments.rows[0]
  const isTocando = departmentName(row).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes('tocando para cristo')
  const isUfEbrac = departmentName(row).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes('ufebrac')
  const enrollmentUrl = isTocando ? socialWhatsApp(value(churchSettings.rows[0],'social_whatsapp'),'Ol\u00e1, a paz do senhor tudo bem? eu gostaria de saber mais sobre o curso de viol\u00e3o.') : ''
  const leader = people.find((person) => person.role === 'leader')?.full_name || value(row, 'leader_label')
  const vice = people.find((person) => person.role === 'vice')?.full_name || value(row, 'vice_label')
  return <><Link to="/app/departamentos" className="text-button"><ChevronLeft size={19} /> Departamentos</Link>
    <Collection data={departments} empty="Departamento não encontrado."><PageHeading title={departmentName(row)}>{value(row, 'description')}</PageHeading>
      <section className="panel"><Image url={departmentImage(row)} className="department-logo detail-logo" alt={'Logo de ' + departmentName(row)} eager /><h2>Liderança</h2>{row?.leadership_image_url ? <Image url={row.leadership_image_url} className="leadership-photo" eager alt={"Liderança de " + departmentName(row)} /> : null}
        {row?.vice_image_url ? <Image url={row.vice_image_url} className="leadership-photo" eager alt={"Vice-liderança de " + departmentName(row)} /> : null}{leader && <p>Liderança: {leader}</p>}{vice && <p>Vice-liderança: {vice}</p>}
        {!leader && !vice && <p>Responsáveis ainda não divulgados.</p>}
        <div className="button-row"><External url={row?.contact_url}>Contato do departamento</External></div>
        <DepartmentRequest department={id} />
      </section>
      {row && <InlineManagement department={id} title="Gerenciar departamento" tables={[
        ...(admin ? ['departments','department_members'] : []),'events','department_programs','announcements','gallery','gallery_photos','schedules','department_requests',
        ...(row.is_worship ? ['worship_playlists','worship_playlist_songs','worship_songs','rehearsals','rehearsal_songs','worship_videos','event_songs'] : []),
        ...(row.is_social ? ['social_campaigns','social_actions','community_requests'] : []),
      ]} selectionStyle="groups">{!admin && <DepartmentDetails row={row} />}{row.is_worship ? <><ActivatePlaylist department={row} /><PublishVideo department={row.id}/></> : null}</InlineManagement>}
      {row?.is_social === true && <div className="button-row social-department-link"><Link className="button primary" to="/app/acao-social">{"Abrir A\u00e7\u00e3o Social"}</Link></div>}
      {isTocando && <section className="panel stack tocando-project"><div><p className="eyebrow">TOCANDO PARA CRISTO</p><h2>CURSO DE VIOLÃO</h2></div>
        <p>O Projeto Tocando para Cristo oferece oportunidades para pessoas que desejam aprender a tocar instrumentos musicais.</p>
        <p><strong>Local:</strong> As aulas serão na Igreja OBPC do bairro Mineirão. R. Ermolau del Cistia, 1310 - Vila Mineirão, Sorocaba - SP.</p>
        <p>Se você deseja participar, entre em contato com nossa equipe para receber todas as informações e realizar sua inscrição.</p>
        {enrollmentUrl ? <a className="button primary" href={enrollmentUrl} target="_blank" rel="noopener noreferrer">INSCREVER-SE</a> : <p>O WhatsApp oficial da Ação Social ainda não está cadastrado.</p>}
      </section>}
      {canSeeDirectory && <section className="panel home-section"><h2>Integrantes</h2>
        {directory?.id === id && directory.error && <Feedback error>{directory.error}</Feedback>}
        {people.length ? <ul className="department-roster">{people.map((person) => <li key={person.user_id}>
          <MemberPhoto path={person.avatar_path} name={person.full_name} />
          <div><strong>{person.full_name}</strong>{person.role === 'leader' ? <span className="role-badge">Líder</span> : person.role === 'vice' ? <span className="role-badge">Vice-líder</span> : null}</div>
        </li>)}</ul> : <p>Nenhum vínculo disponível.</p>}
      </section>}
      <section className="home-section"><SectionHeading>Avisos</SectionHeading><AnnouncementList department={id} /></section>
      {!isUfEbrac && <DepartmentEvents department={id} />}
      {!row?.is_social && <section className="home-section"><SectionHeading>Fotos</SectionHeading><Gallery department={id} /></section>}
    </Collection></>
}

function RehearsalList({ department }: { department: string }) {
  const { allowed } = useManagement(department)
  const data = useRows('rehearsals', { order: 'starts_at', ascending: true, eq: ['department_id', department], select:'*,worship_songs(title)' })
  const setlists = useRows('rehearsal_songs', { order: 'position', ascending: true, select: 'id,rehearsal_id,position,worship_songs(title)' })
  return <Collection data={data} empty="Nenhum ensaio cadastrado."><div className="cards">{data.rows.map((row) => <article className="panel record-card" key={row.id}>
    <h3>{value(row, 'title')}</h3><p>{formatDate(value(row, 'starts_at'), true)} · {value(row, 'location')}</p>
    {row.responsible ? <p>Responsável: {value(row, 'responsible')}</p> : null}<p className="prose-text">{value(row, 'description')}</p>
    {row.worship_songs ? <p><strong>Estamos ensaiando:</strong> {(row.worship_songs as {title:string}).title}</p> : null}
    {row.cancelled ? <Feedback>Ensaio cancelado.</Feedback> : null}
    {!row.cancelled && new Date(value(row,'starts_at')).getTime() > Date.now() && <Attendance field="rehearsal_id" id={row.id} showSummary={allowed} />}
    {setlists.error && <Feedback error>{setlists.error}</Feedback>}
    <ol className="simple-list ordered">{setlists.rows.filter((item) => item.rehearsal_id === row.id).map((item) => <li key={item.id}>{(item.worship_songs as { title?: string } | null)?.title}</li>)}</ol>
  </article>)}</div></Collection>
}

export function Worship() {
  const auth = useAuth()
  const department = useRows('departments', { eq: ['is_worship', true], limit: 1 })
  const id = department.rows[0]?.id
  const canPublish = useManagement(id).allowed
  const [showPublishing,setShowPublishing] = useState(false)
  const allDepartments = useRows('departments')
  const allowed = auth.profile?.status === 'approved' && (auth.profile.role === 'admin' || auth.assignments.some(a => a.role !== 'member' && allDepartments.rows.some(d => d.id === a.department_id && (d.is_worship || ['Mídia','Mídias'].includes(value(d,'title'))))))
  return <><PageHeading title="Ensaios" />
    <Collection data={department} empty="SEM ENSAIOS NO MOMENTO">
      {auth.profile?.status === "approved" && department.rows[0] ? <>
        {canPublish && <div className="worship-publish-actions">
          <section className="panel stack">
            <button className="button primary" aria-expanded={showPublishing} aria-controls="publicar-playlist" onClick={() => setShowPublishing(!showPublishing)}>Playlist</button>
            <div id="publicar-playlist" hidden={!showPublishing}>{showPublishing && <ActivatePlaylist department={department.rows[0]} />}</div>
          </section>
          <PublishVideo department={id} compact />
        </div>}
        <InlineManagement department={id} title="Gerenciar Louvor" selectionStyle="groups" tables={['worship_playlists','worship_playlist_songs','worship_songs','rehearsals','rehearsal_songs','worship_videos','schedules','announcements','events','gallery','gallery_photos']}>
          <DepartmentDetails row={department.rows[0]} />
        </InlineManagement>
        <WorshipContent department={id} />
      </> : <Feedback>A Central está disponível para a administração geral e as lideranças autorizadas de Louvor e Mídias.</Feedback>}
    </Collection>
  </>
}

function WorshipContent({ department }: { department: string }) {
 const songs=useRows('worship_songs',{poll:true,eq:['department_id',department],order:'title',ascending:true})
 const current=useRows('departments',{poll:true,eq:['id',department],limit:1})
 const videos=useRows('worship_videos',{poll:true,eq:['department_id',department]})
 const rehearsals=useRows('rehearsals',{poll:true,eq:['department_id',department]})
 const [search,setSearch]=useState('')
 const [params,setParams]=useSearchParams()
 const [view,setView]=useState('ENSAIOS')
 const [platform,setPlatform]=useState<'youtube'|'spotify'>('youtube')
 const tab=params.get('musica')?'LOUVORES':view
 const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR')
 const filtered={...songs,rows:songs.rows.filter(row=>(!params.get('musica')||row.id===params.get('musica'))&&normalize(value(row,'title')).includes(normalize(search.trim()))).sort((a,b)=>value(a,'title').localeCompare(value(b,'title'),'pt-BR',{sensitivity:'base',numeric:true}))}
 return <section className="home-section stack">
  <div className="toolbar" aria-label="Conteúdos do Louvor">{['ENSAIOS','LOUVORES'].map(item=><button className={'button '+(tab===item?'primary':'secondary')} aria-pressed={tab===item} key={item} onClick={()=>{setView(item);setParams({})}}>{item}</button>)}</div>
  {tab==='ENSAIOS'?<>
    {(current.loading || videos.loading || rehearsals.loading) ? <Feedback>Carregando ensaios...</Feedback> : null}
    {!(current.loading || videos.loading || rehearsals.loading) && (current.error || videos.error || rehearsals.error) ? <Feedback error>Não foi possível carregar os ensaios.</Feedback> : null}
    {!(current.loading || videos.loading || rehearsals.loading) && !(current.error || videos.error || rehearsals.error) && !current.rows[0]?.current_playlist_id && videos.rows.length===0 && rehearsals.rows.length===0 ? <div className="panel"><p>Nenhum ensaio disponível no momento.</p></div> : null}
    {current.rows[0]?.current_playlist_id && <WorshipPlaylist department={current.rows[0]} />}
    {videos.rows.length>0 && <DepartmentVideos department={department}/>}
    {rehearsals.rows.length>0 && <RehearsalList department={department}/>}
  </>:<>
    <div className="worship-platform-switch" role="group" aria-label="Escolher plataforma de louvor">
      <button type="button" className={'button worship-platform-button platform-youtube '+(platform==='youtube'?'selected':'')} aria-pressed={platform==='youtube'} onClick={()=>setPlatform('youtube')}><img src="/icons/social/youtube.png" alt="" aria-hidden="true" />YouTube</button>
      <button type="button" className={'button worship-platform-button platform-spotify '+(platform==='spotify'?'selected':'')} aria-pressed={platform==='spotify'} onClick={()=>setPlatform('spotify')}><img src="/icons/social/spotify.png" alt="" aria-hidden="true" />Spotify</button>
    </div>
    <label>Pesquisar louvores<div className="song-search"><Search size={22} aria-hidden="true"/><input type="search" placeholder="Digite o nome do louvor" value={search} onChange={e=>setSearch(e.target.value)}/></div></label>
    {params.get('musica')&&<button className="text-button" onClick={()=>setParams({})}>Ver todos os louvores</button>}
    <p role="status">{filtered.rows.length} louvores</p>
    <Collection data={filtered} empty="Nenhum louvor encontrado."><div className="cards">{filtered.rows.map((row,index)=><article className="panel record-card worship-song-card" key={row.id}>
      {row.image_url ? <Image url={row.image_url} className="worship-song-cover" alt={'Capa de '+value(row,'title')} eager={index<4} /> : null}
      <h3>{value(row,'title')}</h3>{row.artist?<p>{value(row,'artist')}</p>:null}
      {platform==='spotify' ? row.spotify_url ? <Player url={row.spotify_url} label={value(row,'title')} spotify /> : <><p className="muted">Sem link do Spotify para este louvor.</p>{row.youtube_url ? <External url={row.youtube_url}>Abrir no YouTube</External> : null}</> : row.youtube_url ? <Player url={row.youtube_url} label={value(row,'title')} /> : <><p className="muted">Sem link do YouTube para este louvor.</p>{row.spotify_url ? <Player url={row.spotify_url} label={value(row,'title')} spotify /> : null}</>}
    </article>)}</div></Collection>
  </>}
 </section>
}

export function Prayer() {
  const auth = useAuth()
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState({ text: '', error: false })
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setBusy(true)
    setFeedback({ text: '', error: false })
    try {
      const body = String(data.get('body') || '').trim()
      const name = auth.profile?.full_name
      const {error} = await database().from('prayer_requests').insert({name:name || null,body,anonymous:false})
      if(error) throw error
      form.reset()
      setFeedback({text:'Pedido enviado. Somente os responsáveis autorizados poderão acessá-lo.',error:false})
    } catch (error) { setFeedback({ text: errorMessage(error), error: true }) }
    finally { setBusy(false) }
  }
  return <><PageHeading title="Pedidos de Oração">Seu pedido será guardado com acesso restrito aos responsáveis autorizados.</PageHeading>
    <form className="panel stack form-width" onSubmit={submit}>
      <p>Pedido identificado como {auth.profile?.full_name}. Somente a equipe autorizada terá acesso.</p>
      <label>Pedido de oração<textarea name="body" minLength={5} maxLength={3000} required rows={6} /></label>
      <button className="button primary" disabled={busy}>{busy ? 'Enviando…' : 'Enviar pedido'}</button>
      {feedback.text && <Feedback error={feedback.error}>{feedback.text}</Feedback>}
    </form></>
}

export function Schedules({ department }: {department?:string} = {}) {
  const { profile } = useAuth()
  const data = useRows('schedules', { eq: ['user_id', profile?.id ?? ''], order: 'starts_at', ascending: true, select: '*,departments(title)' })
  return <><PageHeading title="Minhas escalas" /><Collection data={data} empty="Você ainda não tem escalas cadastradas.">
    <div className="cards">{data.rows.filter((row) => !department || row.department_id === department).map((row) => <article className="panel" key={row.id}><h3>{value(row, 'assignment')}</h3><p>{(row.departments as { title?: string } | null)?.title}</p><p>{formatDate(value(row, 'starts_at'), true)}</p><p className="prose-text">{value(row, 'description')}</p></article>)}</div>
  </Collection></>
}

export { Notifications } from '../components/NotificationCenter'






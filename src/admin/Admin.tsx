import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, FolderOpen, Pencil, Plus, ShieldCheck, Trash2, UserCheck, UsersRound } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Collection, Feedback, Image, PageHeading } from '../components/ui'
import { notifyContentChange, useRows, value, type Row } from '../lib/data'
import { formatDate } from '../lib/format'
import { database, errorMessage } from '../lib/supabase'
import { Editor } from './Editor'
import { Media } from './Media'
import { ImportContent } from './ImportContent'
import { Birthdays } from './Birthdays'
import { SecretaryMembers,SecretaryMembersCount } from './Secretary'
import { modules, type Module } from './modules'
import { imageAccept, publicImages, publicImageReference, uploadMedia } from '../lib/media'
import './AdminDashboard.css'

const groups: [string,string[]][] = [
["Página inicial",["home_banners","pastors","service_times"]],
["Fotos do In\u00edcio",["gallery","gallery_photos"]],
["Avisos e lembretes",["home_reminders","announcements"]],
["Agenda e eventos",["events","agenda_recurrences","department_programs","calendar_exceptions"]],
["Departamentos",["departments","department_requests","gallery","gallery_photos","department_members"]],
["Ensaios",["worship_songs","worship_playlists","worship_playlist_songs","rehearsals","rehearsal_songs","event_songs","worship_videos","schedules"]],
["Ação Social",["social_actions","social_campaigns","community_requests"]],
["Contribuições e PIX",["institutional_pix","social_pix"]],
["Redes sociais e informações da igreja",["church_settings"]],
["Conteúdos bíblicos",["verses"]],
["Usuários e permissões",["profiles","prayer_requests"]],
["Configurações administrativas",["notifications","admin_audit"]]
]

const metrics = [
  { table:'profiles', filter:['status','approved'], label:'Integrantes aprovados' },
  { table:'profiles', filter:['status','pending'], label:'Cadastros pendentes' },
  { table:'departments', label:'Departamentos' },
  { table:'events', filter:['starts_at','future'], label:'Próximos eventos' },
  { table:'announcements', filter:['published_at','past'], label:'Avisos publicados' },
]

function Metrics() {
  const [data, setData] = useState<{ label: string; count: number | null }[]>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    const timestamp = new Date().toISOString()
    void Promise.all(metrics.map(async ({ table, filter, label }) => {
      let query = database().from(table).select('id', { head: true, count: 'exact' })
      if (filter) {
        const [column, val] = filter
        query = val === 'future' ? query.gte(column, timestamp) : val === 'past' ? query.lte(column, timestamp) : query.eq(column, val)
      }
      const { count, error } = await query
      return { label, count: error ? null : count }
    })).then((rows) => { if (active) setData(rows) }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [])
  if (failed) return <Feedback error>Não foi possível carregar os indicadores.</Feedback>
  return data ? <div className="metrics">{data.map(({ label, count }) => <article className="panel" key={label}><span>{label}</span><strong>{count ?? 'Indisponível'}</strong></article>)}</div> : <Feedback>Carregando indicadores…</Feedback>
}

function ManagementNavigation({options,selected,admin=false}:{options:Module[];selected?:string;admin?:boolean}){
 const [category,setCategory]=useState('')
 const [search,setSearch]=useState('')
 const sections=groups.map(([label,tables])=>({label,items:options.filter(item=>tables.includes(item.table))})).filter(g=>g.items.length)
 const active=sections.find(g=>g.label===category)||sections.find(g=>g.items.some(i=>i.table===selected))
 const query=search.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR')
 const matches=options.filter(item=>(item.label+' '+item.table).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').includes(query))
 return <section className="management-navigation stack" aria-label="Categorias de gestão">
  <label>Encontrar ferramenta<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pastores, eventos, integrantes…"/></label>
  {query?<div className="management-tools">{matches.map(item=><Link className="panel management-tool" key={item.table} to={'/app/painel/'+item.table}>{item.label}<span>Abrir →</span></Link>)}{!matches.length&&<p>Nenhuma ferramenta encontrada.</p>}</div>:<>
   <div className="management-categories">{sections.map(section=><button type="button" key={section.label} aria-expanded={active?.label===section.label} className={'panel category-choice'+(active?.label===section.label?' selected':'')} onClick={()=>setCategory(section.label)}><FolderOpen size={21}/><span>{section.label}</span><small>{section.items.length} ferramentas</small></button>)}</div>
   {active&&<div className="panel stack"><h2>{active.label}</h2><nav className="management-tools" aria-label={active.label}>{active.items.map(item=><Link className="management-tool" key={item.table} aria-current={selected===item.table?'page':undefined} to={'/app/painel/'+item.table}>{item.label}<span>Abrir →</span></Link>)}{admin&&active.label==="Departamentos"&&<Link className="management-tool" to="/app/painel/importacao">Importador de fotos<span>Abrir &rarr;</span></Link>}</nav></div>}
  </>}
 </section>
}

export function Admin() {
  const { module } = useParams()
  const { profile, assignments, managementMode } = useAuth()
  const admin = profile?.status === 'approved' && profile.role === 'admin'
  const responsible = assignments.filter((item) => item.role === 'leader' || item.role === 'vice')
  const worship = useRows(!admin && responsible.length ? 'departments' : '', { eq: ['is_worship', true], limit: 1 })
  const social = useRows(!admin && responsible.length ? 'departments' : '', { eq: ['is_social', true], limit:1 })
  const options = admin ? modules : modules.filter(({ scope }) =>
    scope === 'prayer' ? profile?.prayer_access :
    scope === 'department' ? responsible.length :
    scope === 'social' ? responsible.some((item) => item.department_id === social.rows[0]?.id) :
    scope === 'worship' && responsible.some((item) => item.department_id === worship.rows[0]?.id))
  const selected = options.find((item) => item.table === module)
  const media = admin && module === 'midia'
  if (!managementMode) return <Feedback>Ative o modo gestor no menu para administrar o aplicativo.</Feedback>
  if (!options.length && worship.loading) return <Feedback>Verificando permissões…</Feedback>
  if (!options.length) return <Feedback error>Seu cadastro não possui permissão para acessar o painel.</Feedback>
  return <main className={'admin-page' + (!module ? ' admin-home' : '')}>
    <header className="admin-page-header"><div><span className="category">ÁREA ADMINISTRATIVA</span><PageHeading title="Painel de gestão" /></div><span className="admin-role-badge"><ShieldCheck size={18} aria-hidden="true" />{admin ? 'Gestão geral' : 'Gestão de departamento'}</span></header>
    <p className="admin-identity">{admin ? "Thiago e Lauren - Gestores" : profile?.full_name}</p>
    {module && <nav className="admin-breadcrumbs" aria-label="Navegação de gestão"><Link to="/app/painel">Painel principal</Link><span>/</span><Link to="/app/painel/controle">Controle do App</Link><span>/</span><span>{selected?.label || ({aprovacoes:"Aprovações",aniversariantes:"Aniversariantes",presentes:"Presentes de aniversário",controle:"Categorias"} as Record<string,string>)[module] || "Gestão"}</span></nav>}
    
    <div className="admin-workspace">
      <div className="admin-content">
        {admin && ['profiles','aprovacoes'].includes(module || '') ? <SecretaryMembers key={module} approvals={module==='aprovacoes'} /> : admin && ['aniversariantes','presentes'].includes(module || '') ? <Birthdays key={module} gifts={module==='presentes'} /> : selected ? <ModulePanel key={selected.table} module={selected} /> : media ? <Media /> : admin && module === "importacao" ? <ImportContent /> : module && module !== "controle" ? <Feedback error>Este módulo não está disponível para o seu acesso.</Feedback> : <>
          {!module && admin && <div className="admin-primary-areas">
 <Link className="panel management-tool admin-shortcut" to="/app/painel/aprovacoes"><span className="admin-shortcut-icon"><UserCheck size={22}/></span><span className="admin-shortcut-copy"><h2>Aprovações</h2><p>Analise solicitações de acesso ao aplicativo.</p></span><span className="admin-shortcut-action">Abrir <ArrowRight size={17}/></span></Link>
 <Link className="panel management-tool admin-shortcut" to="/app/painel/profiles"><span className="admin-shortcut-icon"><UsersRound size={22}/></span><span className="admin-shortcut-copy"><h2>Membros</h2><p>Consulte cadastros e gerencie acessos.</p><SecretaryMembersCount /></span><span className="admin-shortcut-action">Abrir <ArrowRight size={17}/></span></Link>
 <Link className="panel management-tool admin-shortcut" to="/app/painel/controle"><span className="admin-shortcut-icon"><FolderOpen size={22}/></span><span className="admin-shortcut-copy"><h2>Controle do App</h2><p>Organize as ferramentas por área.</p></span><span className="admin-shortcut-action">Abrir <ArrowRight size={17}/></span></Link>
 <Link className="panel management-tool admin-shortcut" to="/app/painel/aniversariantes"><span className="admin-shortcut-icon"><CalendarDays size={22}/></span><span className="admin-shortcut-copy"><h2>Aniversariantes</h2><p>Consulte os aniversários ao longo do ano.</p></span><span className="admin-shortcut-action">Abrir <ArrowRight size={17}/></span></Link>
 </div>}
          {module === "controle" && <ManagementNavigation options={options} admin={admin}/>} 
          {!admin && !module && <ManagementNavigation options={options}/>}
        </>}
      </div>
    </div>
  </main>
}

const statusLabels: Record<string,string> = {pending:'Pendente',approved:'Aprovado',accepted:'Aceito',rejected:'Recusado',blocked:'Suspenso',reviewed:'Analisada'}
const requestLabels: Record<string,string> = { volunteer:'Voluntariado', help:'Pedido de auxílio', suggestion:'Sugestão', account_deletion:'Exclusão de conta' }
const auditLabels: Record<string,string> = { INSERT:'Criação', UPDATE:'Alteração', DELETE:'Exclusão' }
const membershipLabels: Record<string,string> = {member:'Integrante',leader:'Líder',vice:'Vice-líder'}

function PastorsCouplePhoto() {
  const settings = useRows('church_settings', { limit: 1 })
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{text:string;error:boolean}>()
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const current = settings.rows[0]
    if (!current || !file) return
    setBusy(true)
    setNotice(undefined)
    let uploaded: string | undefined
    try {
      const result = await uploadMedia(file, publicImages)
      uploaded = result.path
      const { error } = await database().from('church_settings').update({ pastors_image_url: publicImageReference(result.path) }).eq('id', current.id).select('id').single()
      if (error) throw error
      notifyContentChange('church_settings')
      setFile(undefined)
      setNotice({text:'Foto conjunta dos pastores atualizada.',error:false})
    } catch (error) {
      if (uploaded) await database().storage.from(publicImages).remove([uploaded])
      setNotice({text:errorMessage(error),error:true})
    } finally { setBusy(false) }
  }
  async function removePhoto() {
    const current = settings.rows[0]
    if (!current || !value(current,'pastors_image_url')) return
    if (!window.confirm('Ocultar a foto conjunta dos pastores no Início? O arquivo será mantido no armazenamento.')) return
    setBusy(true)
    setNotice(undefined)
    try {
      const { error } = await database().from('church_settings').update({ pastors_image_url: null }).eq('id', current.id).select('id').single()
      if (error) throw error
      notifyContentChange('church_settings')
      setFile(undefined)
      setNotice({text:'A foto conjunta foi removida do Início.',error:false})
    } catch (error) {
      setNotice({text:errorMessage(error),error:true})
    } finally { setBusy(false) }
  }
  return <section className="panel stack" aria-label="Foto conjunta dos pastores">
    <h3>Foto conjunta dos pastores</h3>
    <p>Esta é a fotografia em que os dois pastores aparecem juntos. Ela é separada das fotos individuais cadastradas abaixo.</p>
    {settings.error ? <Feedback error>{settings.error}</Feedback> : settings.loading ? <Feedback>Carregando a foto conjunta…</Feedback> : settings.rows[0] && value(settings.rows[0],'pastors_image_url') ? <Image url={value(settings.rows[0],'pastors_image_url')} alt="Pastores juntos" className="pastors-photo" eager /> : <Feedback>Nenhuma foto conjunta foi publicada.</Feedback>}
    <form className="stack" onSubmit={save}>
      <label>Escolher nova foto conjunta<input type="file" accept={imageAccept} onChange={event => setFile(event.currentTarget.files?.[0])} /></label>
      <small>JPG, PNG, WebP ou AVIF; até 5 MB.</small>
      <div className="button-row">
        <button className="button primary" disabled={busy || !file || settings.loading || !settings.rows[0]}>{busy ? 'Salvando…' : 'Salvar foto conjunta'}</button>
        {settings.rows[0] && value(settings.rows[0],'pastors_image_url') && <button type="button" className="button danger" disabled={busy} onClick={() => void removePhoto()}>{busy ? 'Atualizando…' : 'Deixar sem foto'}</button>}
      </div>
    </form>
    {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
  </section>
}

export function rowDepartment(row: Row) {
  return value(row, 'department_id') || (row.gallery as { department_id?: string } | undefined)?.department_id ||
    (row.rehearsals as { department_id?: string } | undefined)?.department_id ||
    (row.worship_songs as { department_id?: string } | undefined)?.department_id ||
    (row.worship_playlists as { department_id?: string } | undefined)?.department_id || ''
}

export function ModulePanel({ module, department, recordFilter, defaults, createOnOpen = false }: { module: Module; department?: string; recordFilter?: [string,string]; defaults?: Record<string,string|number|boolean|null>; createOnOpen?: boolean }) {
  const auth = useAuth()
  const admin = auth.profile?.role === 'admin'
  const managerIds = auth.assignments.filter((assignment) => assignment.role !== 'member').map((assignment) => assignment.department_id)
  const select = {
    event_songs:'*,worship_songs(title,department_id),events(title)',
    rehearsals:'*,departments(title),worship_songs(title),worship_playlists(title)',
    admin_audit:'*,profiles(full_name)',
    department_requests:'*,departments(title)',
    department_members:'*,profiles(full_name),departments(title)',
    schedules:'*,profiles(full_name),departments(title)',
    gallery_photos:'*,gallery(title,department_id)',
    rehearsal_songs:'*,rehearsals(title,department_id),worship_songs(title)',
    worship_playlist_songs:'*,worship_playlists(title,department_id),worship_songs(title)',
  }[module.table]
  const data = useRows(module.table, { select,...(module.table==="donation_options"?{eq:["destination","Ação Social"] as [string,string]}:{}) })
  const socialContent = ['social_actions','social_campaigns','community_requests'].includes(module.table)
  const rows = data.rows.filter((row) => (!recordFilter || value(row,recordFilter[0]) === recordFilter[1]) && (module.table !== 'notifications' || !row.announcement_id) &&
    (module.table !== 'verses' || !row.daily_position) &&
    (!department || socialContent || (module.table === 'departments' ? row.id === department : rowDepartment(row) === department)) &&
    (admin || module.scope === 'prayer' || ['social_actions','social_campaigns'].includes(module.table) ||
      (module.table === 'community_requests' && ['help','volunteer'].includes(value(row,'kind'))) || managerIds.includes(rowDepartment(row))))
  const [selected, setSelected] = useState<Row | null | undefined>(() => createOnOpen ? null : undefined)
  const [message, setMessage] = useState('')
  const [filter, setFilter] = useState('')
  const [changed, setChanged] = useState('')
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [names, setNames] = useState<Record<string, string>>({})
  const rosterDepartments = managerIds.join(',')
  useEffect(() => {
    if (admin || module.table !== 'schedules' || !rosterDepartments) return
    let active = true
    const departments = rosterDepartments.split(',')
    void Promise.all(departments.map((dept) => database().rpc('department_directory', { dept }))).then((results) => {
      if (active) setNames(Object.fromEntries(results.flatMap(({ data }) =>
        ((data ?? []) as { user_id: string; full_name: string }[]).map(({ user_id, full_name }) => [user_id, full_name]))))
    })
    return () => { active = false }
  }, [admin, module.table, rosterDepartments])
  const nameOf = (row: Row) => (module.table === 'community_requests' ? requestLabels[value(row,'kind')] : '') || (row.profiles as { full_name?: string } | undefined)?.full_name || names[value(row, 'user_id')] ||
    (row.worship_songs as { title?: string } | undefined)?.title || value(row, module.title ?? 'title') ||
    (row.gallery as { title?: string } | undefined)?.title || (module.table === 'prayer_requests' ? (row.anonymous ? 'Pedido anônimo' : 'Pedido de oração') : 'Imagem sem título')
  const [statusFilter,setStatusFilter] = useState('')
  const current = rows.filter((row) => (!statusFilter || row.status === statusFilter) && (nameOf(row) + ' ' + value(row,'email') + ' ' + (statusLabels[value(row,'status')] ?? '')).toLocaleLowerCase('pt-BR').includes(filter.toLocaleLowerCase('pt-BR')))
  async function duplicate(row: Row) {
    setChanged(row.id)
    try {
      const { error } = await database().rpc('duplicate_worship_playlist',{source:row.id})
      if (error) throw error
      notifyContentChange(module.table)
      setMessage('Cópia salva como rascunho.')
    } catch (error) { setMessage(errorMessage(error)) }
    finally { setChanged('') }
  }
  async function remove(row: Row) {
    if (!window.confirm('Excluir este registro?')) return
    setChanged(row.id)
    try {
      const { error } = await database().from(module.table).delete().eq('id', row.id).select('id').single()
      if (error) throw error
      setMessage('Registro excluído.')
      notifyContentChange(module.table)
      auth.refresh()
    } catch (error) { setMessage(errorMessage(error)) }
    finally { setChanged('') }
  }
  async function removeAllNotifications() {
    if (!admin || module.table !== 'notifications') return
    if (!window.confirm('Excluir todas as notifica\u00e7\u00f5es manuais? Notifica\u00e7\u00f5es vinculadas a avisos publicados ser\u00e3o preservadas. Esta a\u00e7\u00e3o n\u00e3o pode ser desfeita.')) return
    setBulkDeleting(true)
    try {
      const { data: deleted, error } = await database().from('notifications').delete().is('announcement_id', null).select('id')
      if (error) throw error
      setMessage(`Notifica\u00e7\u00f5es exclu\u00eddas: ${deleted?.length ?? 0}.`)
      data.refresh()
      notifyContentChange('notifications')
      auth.refresh()
    } catch (error) { setMessage(errorMessage(error)) }
    finally { setBulkDeleting(false) }
  }
  if (selected !== undefined) return <>
    <button className="text-button" onClick={() => setSelected(undefined)}><ArrowLeft size={17} /> Voltar para {module.label}</button>
    <Editor module={module} row={selected} department={department} defaults={defaults} onSaved={() => { setSelected(undefined); setMessage('Registro salvo.'); notifyContentChange(module.table); auth.refresh() }} />
    </>
  return <>
    <div className="section-heading"><h2>{module.label}</h2><div className="button-row">
      {admin && module.table === 'notifications' && <button type="button" className="button danger" disabled={bulkDeleting} onClick={() => void removeAllNotifications()}><Trash2 size={17} /> {bulkDeleting ? 'Excluindo...' : 'Excluir tudo'}</button>}
      {!module.noCreate && !(department && module.table === 'departments') && <button className="button primary" onClick={() => { setMessage(''); setSelected(null) }}><Plus size={18} /> Novo registro</button>}
    </div></div>
    {admin && module.table === 'pastors' && <PastorsCouplePhoto />}
    {module.table === 'notifications' && <p>Deixe o departamento em branco e nenhum integrante selecionado para avisar todos os integrantes aprovados.</p>}
    {message && <Feedback error={message !== 'Registro salvo.' && message !== 'Registro exclu\u00eddo.' && !message.startsWith('Notifica\u00e7\u00f5es exclu\u00eddas:')}>{message}</Feedback>}
    <form className="toolbar" onSubmit={(event: FormEvent) => event.preventDefault()}><label className="inline-label">Buscar<input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
      {module.table === 'profiles' && <label>Situação<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">Todas</option>
        {['pending','approved','rejected','blocked'].map((id) => <option value={id} key={id}>{statusLabels[id]}</option>)}
      </select></label>}
    </form>
    <Collection data={{ ...data, rows: current }} empty="Nenhum registro encontrado."><div className="stack">
      {current.map((row) => {
        const canDelete = !module.noDelete && !(department && module.table === 'departments') && (admin || auth.assignments.some((item) => (item.role === 'leader' || (item.role === 'vice' && item.can_delete)) && item.department_id === rowDepartment(row)))
        const own = module.table === 'profiles' && row.id === auth.profile?.id
        const rehearsalDetails = module.table === 'rehearsals' ? [row.cancelled ? 'Cancelado' : 'Agendado',value(row,'location'),value(row,'responsible') ? 'Responsável: ' + value(row,'responsible') : '',(row.worship_songs as { title?:string } | null)?.title,(row.worship_playlists as { title?:string } | null)?.title].filter(Boolean).join(' · ') : ''
        const secondary = [module.table === 'schedules' && nameOf(row) !== value(row, 'assignment') ? value(row, 'assignment') : '', rehearsalDetails, value(row, 'email'), ({draft:'Rascunho',published:'Publicado',archived:'Arquivado'} as Record<string,string>)[value(row,'state')], statusLabels[value(row, 'status')], (row.departments as { title?: string } | undefined)?.title,
          module.table === 'department_members' ? membershipLabels[value(row, 'role')] : '',
          module.table === 'prayer_requests' ? (row.reviewed ? 'Acompanhado' : 'Pendente') : '', formatDate(value(row, 'starts_at'), true)].filter(Boolean).join(' · ')
        return <article key={row.id} className="panel admin-row"><div><h3>{nameOf(row)}</h3>{secondary && <p>{secondary}</p>}
          {['prayer_requests','community_requests'].includes(module.table) && <p className="prose-text">{value(row,'body')}</p>}
          {module.table === 'admin_audit' && <p>{[auditLabels[value(row,'operation')],modules.find((item) => item.table === row.resource)?.label ?? value(row,'resource'),formatDate(value(row,'created_at'),true)].filter(Boolean).join(' · ')}</p>}</div>
          <div className="button-row">{!own && !module.readOnly && (module.table !== 'department_requests' || row.status === 'pending') && <button className="button secondary compact" onClick={() => setSelected(row)}><Pencil size={15} /> Editar</button>}
            {module.table === 'worship_playlists' && <button className="button secondary compact" disabled={changed === row.id} onClick={() => void duplicate(row)}>Duplicar como rascunho</button>}
            {canDelete && <button className="button danger compact" disabled={changed === row.id} onClick={() => void remove(row)}>Excluir</button>}</div>
        </article>
      })}
    </div></Collection>
  </>
}


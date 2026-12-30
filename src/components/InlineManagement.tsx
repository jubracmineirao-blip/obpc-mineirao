import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react'
import { Building2, CalendarDays, Clock3, HeartHandshake, Images, Megaphone, Music2, Repeat2, Settings2, Users } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { modules } from '../admin/modules'
import { database, errorMessage } from '../lib/supabase'
import { notifyContentChange, value, type Row } from '../lib/data'
import { Feedback } from './ui'
import './AgendaManagement.css'

const ModulePanel = lazy(() => import('../admin/Admin').then(({ ModulePanel }) => ({ default:ModulePanel })))

export function useManagement(department?: string) {
  const { profile, assignments, managementMode } = useAuth()
  const admin = managementMode && profile?.status === 'approved' && profile.role === 'admin'
  const manager = managementMode && profile?.status === 'approved' && assignments.some((item) =>
    item.department_id === department && item.role !== 'member')
  return { admin, allowed:admin || manager }
}

export function InlineManagement({ department, tables, children, title = 'Gerenciar conteúdo', recordFilter, defaults, adminWithoutMode = false, createOnOpen = false, selectionStyle = 'select' }: {
  department?: string; tables: string[]; children?: ReactNode; title?: string; recordFilter?: [string,string]; defaults?: Record<string,string|number|boolean|null>; adminWithoutMode?: boolean; createOnOpen?: boolean; selectionStyle?: 'select' | 'cards' | 'groups'
}) {
  const auth = useAuth()
  const { allowed } = useManagement(department)
  const adminAllowed = adminWithoutMode && auth.profile?.status === 'approved' && auth.profile.role === 'admin'
  const [open,setOpen] = useState(false)
  const [selected,setSelected] = useState('')
  const [selectedGroup,setSelectedGroup] = useState('')
  if (!allowed && !adminAllowed) return null
  const options = tables.flatMap((table) => modules.find((item) => item.table === table) ?? [])
  const module = options.length === 1 ? options[0] : options.find((item) => item.table === selected)
  const agendaChoice: Record<string,{ description:string; icon:typeof CalendarDays }> = {
    events:{ description:'Cultos especiais, congressos, reuniões e eventos com data definida.',icon:CalendarDays },
    agenda_recurrences:{ description:'Programações mensais, anuais e períodos com vários dias.',icon:Repeat2 },
    service_times:{ description:'Dias e horários fixos exibidos no bloco de cultos.',icon:Clock3 },
    department_programs:{ description:'Programações semanais dos departamentos.',icon:Building2 },
    calendar_exceptions:{ description:'Cancelar uma ocorrência ou publicar um aviso para uma data.',icon:Settings2 },
  }
  const departmentGroups = [
    { id:'identity',label:'Informações e equipe',description:'Dados públicos e vínculos de integrantes.',icon:Users,tables:['departments','department_members'] },
    { id:'schedule',label:'Agenda e comunicados',description:'Eventos, programações e avisos do departamento.',icon:CalendarDays,tables:['events','department_programs','announcements'] },
    { id:'media',label:'Fotos e vídeos',description:'Álbuns e arquivos publicados pelo departamento.',icon:Images,tables:['gallery','gallery_photos'] },
    { id:'people',label:'Integrantes e escalas',description:'Solicitações de participação e escalas.',icon:Users,tables:['department_requests','schedules'] },
    { id:'worship-playlists',label:'Playlists e vídeos',description:'Publicações do YouTube e Spotify para a equipe.',icon:Music2,tables:['worship_playlists','worship_playlist_songs','worship_videos'] },
    { id:'worship-songs',label:'Louvores',description:'Cadastro, links e organização dos louvores.',icon:Music2,tables:['worship_songs'] },
    { id:'rehearsals',label:'Ensaios e repertório',description:'Datas dos ensaios e louvores preparados para cada encontro.',icon:CalendarDays,tables:['rehearsals','rehearsal_songs'] },
    { id:'service-setlists',label:'Repertórios dos cultos',description:'Louvores associados aos cultos e eventos.',icon:Music2,tables:['event_songs'] },
    { id:'social',label:'Campanhas e histórico',description:'Acompanhe campanhas e registre as ações realizadas.',icon:HeartHandshake,tables:['social_campaigns','social_actions'] },
    { id:'social-requests',label:'Solicitações recebidas',description:'Consulte pedidos de apoio, voluntariado e outras solicitações.',icon:Users,tables:['community_requests'] },
    { id:'social-events',label:'Eventos e comunicados',description:'Informações públicas e programações da Ação Social.',icon:Megaphone,tables:['events','announcements'] },
    { id:'social-albums',label:'Fotos e álbuns',description:'Organize os álbuns e as publicações de fotos.',icon:Images,tables:['gallery','gallery_photos'] },
  ].map((group) => ({ ...group, modules:options.filter((item) => group.tables.includes(item.table)) })).filter((group) => group.modules.length > 0)
  const activeGroup = departmentGroups.find((group) => group.id === selectedGroup)
  return <details id="gestao-departamento" className="panel inline-management" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary><Settings2 size={20} aria-hidden="true" /> {title}</summary>
    {open && <div className="stack management-content">
      {selectionStyle === 'groups' && children ? <details className="department-quick-tools"><summary><Settings2 size={18} aria-hidden="true" />Edição rápida e publicações</summary><div className="department-quick-tools-content">{children}</div></details> : children}
      {selectionStyle === 'groups' && options.length > 1 ? <section className="department-management" aria-label="Ferramentas de gestão do departamento">
        <div className="department-management-heading"><div><span className="category">Painel do departamento</span><h2>O que deseja gerenciar?</h2></div><p className="muted">As ferramentas são organizadas por assunto. Escolha uma área para abrir as ações disponíveis.</p></div>
        <div className="department-management-groups">{departmentGroups.map((group) => { const Icon = group.icon; return <button type="button" key={group.id} className={'department-management-group' + (selectedGroup === group.id ? ' is-selected' : '')} aria-pressed={selectedGroup === group.id} onClick={() => { setSelectedGroup(group.id); setSelected('') }}>
          <span className="department-management-icon"><Icon size={20} aria-hidden="true" /></span><strong>{group.label}</strong><span className="muted">{group.description}</span><small>{group.modules.length} {group.modules.length === 1 ? 'ferramenta' : 'ferramentas'}</small>
        </button>})}</div>
        {activeGroup && <div className="department-management-tools"><div><h3>{activeGroup.label}</h3><p className="muted">Selecione uma ferramenta para abrir os registros.</p></div><div className="department-management-tool-list">{activeGroup.modules.map((item) => <button type="button" key={item.table} className={'button ' + (selected === item.table ? 'primary' : 'secondary')} aria-pressed={selected === item.table} onClick={() => setSelected(item.table)}>{item.label}</button>)}</div></div>}
        {module && <div className="agenda-management-editor"><Suspense fallback={<Feedback>Carregando a área de edição…</Feedback>}>
          <ModulePanel key={module.table + department + (recordFilter?.[1] ?? '')} module={module} department={department} recordFilter={recordFilter} defaults={defaults} createOnOpen={createOnOpen} />
        </Suspense></div>}
      </section> : selectionStyle === 'cards' && options.length > 1 ? <section className="agenda-management" aria-label="Áreas de edição da agenda">
        <div><h2>O que você deseja organizar?</h2><p className="muted">Escolha uma área. Seus eventos e regras existentes serão mantidos.</p></div>
        <div className="agenda-management-choices">
          {options.map((item) => {
            const choice = agendaChoice[item.table] ?? { description:'Gerencie os registros desta área.',icon:CalendarDays }
            const Icon = choice.icon
            return <button type="button" className={'agenda-management-choice' + (selected === item.table ? ' is-selected' : '')} aria-pressed={selected === item.table} key={item.table} onClick={() => setSelected(item.table)}>
              <span className="agenda-management-icon"><Icon size={20} aria-hidden="true" /></span>
              <strong>{item.label}</strong><span className="muted">{choice.description}</span>
            </button>
          })}
        </div>
        {module && <div className="agenda-management-editor"><Suspense fallback={<Feedback>Carregando a área de edição…</Feedback>}>
          <ModulePanel key={module.table + department + (recordFilter?.[1] ?? '')} module={module} department={department} recordFilter={recordFilter} defaults={defaults} createOnOpen={createOnOpen} />
        </Suspense></div>}
      </section> : options.length > 1 && <label>O que deseja editar?
        <select aria-label="O que deseja editar?" value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Escolha uma opção</option>
          {options.map((item) => <option value={item.table} key={item.table}>{item.label}</option>)}
        </select>
      </label>}
      {selectionStyle === 'select' && module && <Suspense fallback={<Feedback>Carregando opções de gestão…</Feedback>}>
        <ModulePanel key={module.table + department + (recordFilter?.[1] ?? '')} module={module} department={department} recordFilter={recordFilter} defaults={defaults} createOnOpen={createOnOpen} />
      </Suspense>}
    </div>}
  </details>
}

export function DepartmentDetails({ row }: { row: Row }) {
  const [busy,setBusy] = useState(false)
  const [status,setStatus] = useState<{ text:string; error:boolean }>()
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setStatus(undefined)
    try {
      const { error } = await database().rpc('save_department_details',{
        target:row.id,
        summary:String(form.get('summary') ?? '').trim() || null,
        published_contact:String(form.get('contact') ?? '').trim() || null,
        picture:String(form.get('picture') ?? '').trim() || null,
      })
      if (error) throw error
      notifyContentChange('departments')
      setStatus({ text:'Informações do departamento salvas.',error:false })
    } catch (error) { setStatus({ text:errorMessage(error),error:true }) }
    finally { setBusy(false) }
  }
  return <form className="stack" onSubmit={save}>
    <h2>Informações públicas</h2>
    <label>Descrição<textarea name="summary" rows={3} maxLength={6000} defaultValue={value(row,'description')} /></label>
    <label>Link de contato<input name="contact" type="url" defaultValue={value(row,'contact_url')} /></label>
    <label>Link HTTPS do logotipo ou imagem oficial<input name="picture" defaultValue={value(row,'image_url')} /></label>
    <button type="submit" className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar informações'}</button>
    {status && <Feedback error={status.error}>{status.text}</Feedback>}
  </form>
}

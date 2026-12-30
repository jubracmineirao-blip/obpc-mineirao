import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { DepartmentDetails, InlineManagement } from '../components/InlineManagement'
import { Prayer } from './MemberPages'
import { useAuth } from '../auth/AuthProvider'
import { CommunityRequest } from '../components/CommunityRequest'
import { Collection, External, Image, PageHeading } from '../components/ui'
import { notifyContentChange, useRows,value,type Row } from '../lib/data'
import { useChurchClock } from '../lib/church-clock'
import { churchDate,formatDate } from '../lib/format'
import { database,errorMessage } from '../lib/supabase'
import { Feedback } from '../components/ui'

const monthFormat = new Intl.DateTimeFormat('pt-BR',{ month:'long', timeZone:'UTC' })
const periodOf = (row: Row) => value(row,'action_date') || value(row,'month_key')

function SocialProjectEditor({ department }: { department: Row }) {
  const [open,setOpen] = useState(false)
  const [text,setText] = useState(value(department,'about_project'))
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState<{ text:string; error:boolean }>()
  useEffect(() => { setText(value(department,'about_project')) },[department.id,department.about_project])
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      const { error } = await database().from('departments').update({ about_project:text.trim() || null }).eq('id',department.id).select('id').single()
      if (error) throw error
      notifyContentChange('departments')
      setMessage({ text:'Apresentação do projeto salva.',error:false })
    } catch (error) { setMessage({ text:errorMessage(error),error:true }) }
    finally { setBusy(false) }
  }
  return <section className="social-project-editor">
    <div><span className="category">Apresentação pública</span><h2>Sobre o projeto</h2><p className="muted">Edite o texto exibido na página da Ação Social.</p></div>
    <button type="button" className="button secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fechar editor' : 'Editar apresentação'}</button>
    {open && <form className="social-project-form" onSubmit={save}>
      <label htmlFor="social-project-about">Texto de apresentação<textarea id="social-project-about" value={text} onChange={(event) => setText(event.target.value)} rows={7} maxLength={6000} placeholder="Apresente o trabalho da Ação Social e as formas de buscar apoio." /></label>
      <small className="muted">As quebras de linha serão mantidas na página pública. Deixe vazio para ocultar esse texto.</small>
      {message && <Feedback error={message.error}>{message.text}</Feedback>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar apresentação'}</button>
    </form>}
  </section>
}

export function useActiveCampaigns() {
  const campaigns = useRows('social_campaigns',{limit:60})
  const today = churchDate()
  return {...campaigns,rows:campaigns.rows.filter((row) =>
    (!row.starts_on || String(row.starts_on) <= today) && (!row.deadline || String(row.deadline) >= today))}
}

export function Social() {
  const auth=useAuth()
  const {hash}=useLocation()
  useEffect(()=>{if(hash==='#oracao')document.getElementById('oracao')?.scrollIntoView()},[hash])
  const campaigns = useActiveCampaigns()
  const socialDepartment = useRows('departments',{eq:['is_social',true],limit:1}).rows[0]
  const actions = useRows('social_actions',{ order:'month_key', limit:144 })
  const info = useRows('church_settings',{limit:1}).rows[0]
  const [year,setYear] = useState('')
  const currentYear = useChurchClock().today.slice(0,4)
  const years = Array.from(new Set([currentYear,"2027",...actions.rows.map((row) => periodOf(row).slice(0,4)).filter((candidate) => /^\d{4}$/.test(candidate))])).sort()
  const selected = years.includes(year) ? year : ''
  return <>
    <PageHeading title="Ação Social - Vila Mineirão">{value(socialDepartment,'description') || value(info,'social_description')}</PageHeading>
    {socialDepartment && <InlineManagement department={socialDepartment.id} tables={['social_campaigns','social_actions','community_requests','announcements','events','gallery','gallery_photos']} title="Gerenciar Ação Social" selectionStyle="groups">
      <SocialProjectEditor department={socialDepartment} />
      <DepartmentDetails row={socialDepartment} />
    </InlineManagement>}
    <div>
      <section className="panel stack"><h2>Sobre o Nosso Projeto:</h2>{(socialDepartment?.about_project?String(socialDepartment.about_project):"O Projeto Ação Social & Evangelismo realiza ações sociais todos os meses, de janeiro a dezembro, levando ajuda, cuidado e esperança a quem precisa.\n\nAqui você pode pedir apoio, conhecer nosso trabalho e entrar em contato com a equipe, tudo de forma segura, respeitosa e confidencial.\n\nAgora também estamos em parceria com o Projeto Tocando para Cristo, que oferece oportunidades para pessoas que desejam aprender a tocar instrumentos musicais. As vagas estão abertas para quem tem interesse em desenvolver esse talento.\n\n💬 Você não está sozinho(a).").split(/\n\s*\n/).filter((paragraph)=>!paragraph.includes("Projeto Tocando para Cristo")).map((paragraph,index)=><p key={index}>{paragraph}</p>)}
        <div className="button-row"><External url={socialDepartment?.contact_url || info?.social_whatsapp}>WhatsApp da Ação Social</External><Link className="text-button" to="/app/contribuicoes">Ver contribuições</Link></div>
      </section>
      
    </div>

    <section id="oracao" className="home-section">{auth.profile?.status === "approved" ? <Prayer /> : <div className="panel stack"><h2>Pedidos de oração</h2><p>Entre com sua conta aprovada para enviar um pedido privado.</p><Link className="button secondary" to="/entrar">Entrar</Link></div>}{auth.managementMode && (auth.profile?.role === "admin" || auth.profile?.prayer_access) ? <Link className="button secondary" to="/app/painel/prayer_requests">Administrar pedidos</Link> : null}</section>
    <section className="home-section stack"><h2>Histórico das ações</h2>
      <Collection data={{ ...actions, rows: [{id:selected}] }} empty="Histórico indisponível.">
        <div className="button-row">{years.map(item=><button className={"button "+(selected===item?"primary":"secondary")} key={item} aria-expanded={selected===item} onClick={()=>setYear(selected===item?"":item)}>{item}</button>)}</div>
        {selected && Array.from({length:12},(_,index) => index+1).map((month) => {
          const prefix = selected + '-' + String(month).padStart(2,'0')
          const rows = actions.rows.filter((row) => periodOf(row).startsWith(prefix))
          return <details key={prefix} className="panel history-month"><summary>{monthFormat.format(new Date(prefix + '-01T12:00:00Z'))} <small>{!rows.length && selected==='2027' ? '– Em breve' : '· '+rows.length+' '+(rows.length===1?'registro':'registros')}</small></summary>
            {rows.length ? rows.map((row) => <article key={row.id} className="stack">
              <h3>{value(row,'title')}</h3>{typeof row.status === 'string' && <p className="category">{({planned:'Planejada',completed:'Realizada',not_completed:'Não realizada',changed:'Alterada',cancelled:'Cancelada'} as Record<string,string>)[row.status]}</p>}<p>{formatDate(value(row,'action_date'))}</p>
              <Image url={row.image_url} className="wide-image" />
              <p className="prose-text">{value(row,'description')}</p><p>{value(row,'location')}</p><p>{value(row,'results')}</p>

              {row.gallery_id ? <Link className="text-button" to={'/app/galeria/' + value(row,'gallery_id')}>Ver álbum da ação</Link> : null}
            </article>) : <p>{selected==='2027'?'Em breve. As publicações deste mês aparecerão aqui.':'Nenhum registro publicado para este mês.'}</p>}
          </details>
        })}
      </Collection>
    </section>
  </>
}

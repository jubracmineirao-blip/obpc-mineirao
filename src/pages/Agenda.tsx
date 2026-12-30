import {CalendarExceptions} from '../components/CalendarExceptions'
import {applyCalendarExceptions} from '../lib/events'
import {useAuth} from '../auth/AuthProvider'
import {Editor} from '../admin/Editor'
import {modules} from '../admin/modules'
import {notifyContentChange} from '../lib/data'
import { useState } from 'react'
import { CalendarDays, ChevronLeft, MapPin } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Attendance } from '../components/Attendance'
import { FavoriteButton } from '../components/Favorites'
import { Collection, External, Image, PageHeading } from '../components/ui'
import { useRows, value, type Row } from '../lib/data'
import { agendaRuleOccurrences, downloadEvent, mergePrograms, recurringServices, shiftDay, suppressRegularProgramsOnEventDays } from '../lib/events'
import { formatDate } from '../lib/format'
import { InlineManagement } from '../components/InlineManagement'
import { useDepartmentPrograms } from '../lib/department-programs'
import { useChurchClock } from '../lib/church-clock'
import { useUpcoming } from '../lib/upcoming'
import { CalendarMonth, eventDate } from './CalendarMonth'

function EventCard({ row, detail = false }: { row: Row; detail?: boolean }) {
  const starts = value(row,'starts_at')
  const title = value(row,'title')
  const location = value(row,'location')
  const real = !row.recurring && !row.rehearsal
  return <article className="panel record-card">
    <Image url={row.image_url} className="card-image" />
    <p className="category">{value(row,'category')}{row.cancelled ? ' · Cancelado' : row.agenda_rule_id ? ' · Programação recorrente' : row.recurring ? ' · Horário regular' : ''}</p>
    <h3>{title}</h3>
    <p className="with-icon"><CalendarDays size={17} aria-hidden="true" />{starts ? formatDate(starts,true) : formatDate(value(row,'planned_date')) + ' · Horário a confirmar'}</p>
    {location && <p className="with-icon"><MapPin size={17} aria-hidden="true" />{location}</p>}
    <p className="prose-text">{value(row,'description')}</p>
    <p className="muted">{row.is_public ? 'Aberto ao público' : 'Área do integrante'}</p>
    <External url={row.registration_url}>Informações e inscrição</External>
    <div className="button-row">
      {real && <FavoriteButton kind="event_id" id={row.id} />}
      {real && !detail && <Link className="text-button" to={'/app/agenda/' + row.id}>Ver detalhes</Link>}
      {(detail || !real) && starts && !row.cancelled && <button type="button" className="button secondary" onClick={() => downloadEvent(row,true)}>Adicionar ao calendário</button>}
    </div>
    {Boolean(row.rehearsal) && !row.cancelled && Date.parse(starts) > Date.now() && <Attendance field="rehearsal_id" id={row.id} />}
    {real && detail && !row.cancelled && new Date(starts).getTime() > Date.now() && <Attendance field="event_id" id={row.id} />}
  </article>
}


export function EventDetails() {
  const { id = '' } = useParams()
  const data = useRows(/^[0-9a-f-]{36}$/i.test(id) ? 'events' : '', { eq:['id',id], limit:1 })
  return <>
    <Link className="text-button" to="/app#calendario"><ChevronLeft size={20} /> Agenda</Link>
    <PageHeading title="Detalhes do evento" />
    <Collection data={data} empty="Este evento não está disponível.">{data.rows.map((row) => <EventCard key={row.id} row={row} detail />)}</Collection>
  </>
}

export function Agenda() {
  const auth=useAuth()
  const [adding,setAdding]=useState(false)
  const { now,today } = useChurchClock()
  const upcoming = useUpcoming(today,now)
  const [browsedMonth,setBrowsedMonth] = useState<string | null>(null)
  const [selection,setSelection] = useState('')
  const month = browsedMonth ?? today.slice(0,7)
  const day = selection.startsWith(month + '-') ? selection : (month === today.slice(0,7) ? today : month + '-01')
  const hasSelectedDay = selection.startsWith(month + '-')
  function shiftMonth(change: number) {
    const date = new Date(month + '-01T12:00:00Z')
    date.setUTCMonth(date.getUTCMonth() + change)
    return date.toISOString().slice(0,7)
  }
  const from = month + '-01'
  const until = shiftMonth(1) + '-01'
  const exceptions=useRows('calendar_exceptions',{gte:['exception_date',from],lte:['exception_date',until]})
  const events = useRows('events', { order:'starts_at', ascending:true, limit:250, cachePublic:true,
    gte:['starts_at',from + 'T00:00:00-03:00'], lte:['starts_at',until + 'T02:59:59.999Z'] })
  const times = useRows('service_times', { order:'weekday', ascending:true, cachePublic:true })
  const info = useRows('church_settings',{limit:1,cachePublic:true})
  const agendaRules = useRows('agenda_recurrences',{cachePublic:true})
  const departmentPrograms = useDepartmentPrograms(from,until,events.rows)
  const rows = suppressRegularProgramsOnEventDays([...mergePrograms(recurringServices(times.rows,from,until,value(info.rows[0],'address')),events.rows),...departmentPrograms.rows,...agendaRuleOccurrences(agendaRules.rows,from,until)])
    .sort((a,b) => (Date.parse(value(a,'starts_at')) || Infinity) - (Date.parse(value(b,'starts_at')) || Infinity) || Number(a.sequence || 0) - Number(b.sequence || 0))
  const displayed = applyCalendarExceptions(rows,exceptions.rows).filter((row) => eventDate(row) === day)
  return <>
    <h2>Agenda</h2>
    <InlineManagement tables={['events','agenda_recurrences','service_times','department_programs','calendar_exceptions']} title="Gerenciar agenda" selectionStyle="cards" />
    {!upcoming.loading && !upcoming.error && upcoming.nextEvent && <section className="panel next-program">
      <CalendarDays size={25} aria-hidden="true" />
      <div><h2>Próximo evento da igreja</h2>
        <strong>{value(upcoming.nextEvent,'title')}</strong><p>{value(upcoming.nextEvent,'starts_at') ? formatDate(value(upcoming.nextEvent,'starts_at'),true) : formatDate(value(upcoming.nextEvent,'planned_date')) + ' · Horário a confirmar'}</p>
      </div>
    </section>}
    <div className="calendar-layout home-section">
      <CalendarMonth month={month} day={day} today={today} rows={applyCalendarExceptions(rows,exceptions.rows)} onDay={setSelection}
        onMonth={(change) => { setBrowsedMonth(shiftMonth(change)); setSelection('') }}
        onToday={() => { setBrowsedMonth(null); setSelection('') }} />
      {hasSelectedDay && <section className="stack" aria-label="Programação do dia">
        <h2>{formatDate(day)}</h2>{auth.managementMode&&auth.profile?.role==="admin"&&<CalendarExceptions day={day} rows={rows.filter(r=>eventDate(r)===day)} exceptions={exceptions.rows.filter(r=>r.exception_date===day)}/>}
        {auth.managementMode&&auth.profile?.role==="admin" && <button className="button primary" onClick={()=>setAdding(!adding)}>{adding?"Fechar cadastro":"Adicionar evento especial"}</button>}
        {adding&&auth.managementMode&&auth.profile?.role==="admin"&&<Editor key={day} module={modules.find(m=>m.table==="events")!} row={null} defaults={{starts_at:day+"T19:00:00-03:00",category:"Eventos especiais",is_public:true}} onSaved={()=>{setAdding(false);notifyContentChange("events")}}/>}
        <Collection data={{...events, error:events.error || times.error || departmentPrograms.error || exceptions.error || agendaRules.error, loading:events.loading || times.loading || departmentPrograms.loading || exceptions.loading || agendaRules.loading, rows:displayed,
          refresh:() => { events.refresh(); times.refresh(); departmentPrograms.refresh(); exceptions.refresh(); agendaRules.refresh() }}} empty="Nenhuma programação para este dia.">
          <div className="stack">{displayed.map((row) => <EventCard key={row.id} row={row} />)}</div>
        </Collection>
      </section>}
    </div>
  </>
}

export function DepartmentEvents({ department }: { department: string }) {
  const { today } = useChurchClock()
  const until = shiftDay(today, 93)
  const events = useRows('events',{poll:true, order:'starts_at', ascending:true, eq:['department_id',department], gte:['starts_at',today+'T00:00:00-03:00'], lte:['starts_at',until+'T02:59:59.999Z'] })
  const programs = useDepartmentPrograms(today,until,events.rows,department)
  const rows = [...events.rows,...programs.rows].sort((a,b)=>(Date.parse(value(a,'starts_at'))||Date.parse(value(a,'planned_date'))||Infinity)-(Date.parse(value(b,'starts_at'))||Date.parse(value(b,'planned_date'))||Infinity))
  if(events.loading || programs.loading || events.error || programs.error || !rows.length)return null
  const data = {...events,rows,loading:false,error:'',refresh:()=>{events.refresh();programs.refresh()}}
  return <section className="home-section"><h2>Próximas programações</h2><Collection data={data} empty="Nenhuma programação cadastrada."><div className="cards">{rows.map((row) => <EventCard key={row.id} row={row} />)}</div></Collection></section>
}

import {MemberPhoto} from './MemberPhoto'
import { useState } from 'react'
import { useRpc } from '../lib/rpc-data'
import { useChurchClock } from '../lib/church-clock'
import { value,type Row } from '../lib/data'
import { database,errorMessage } from '../lib/supabase'
import { formatDate } from '../lib/format'
import { Collection,Feedback } from '../components/ui'

function weekDays(today:string) {
 const date=new Date(today+'T12:00:00Z')
 date.setUTCDate(date.getUTCDate()-date.getUTCDay())
 return Array.from({length:7},(_,n)=>{
  const next=new Date(date)
  next.setUTCDate(next.getUTCDate()+n)
  return next.toISOString().slice(5,10)
 })
}
const statuses:Record<string,string>={pending:'Pendente',prepared:'Separado',delivered:'Entregue'}
export function Birthdays({gifts=false}:{gifts?:boolean}) {
 const {today}=useChurchClock()
 const [selectedYear,setYear]=useState('')
 const year=Number(selectedYear || today.slice(0,4))
 const [period,setPeriod]=useState('year')
 const [status,setStatus]=useState('')
 const data=useRpc<Row[]>('secretary_birthdays',{year_number:year},[])
 const week=weekDays(today)
 const rows=data.data.filter(row=>(!status || row.gift_status===status) &&
 (period==='year' || period==='today' && row.birthday===today.slice(5) ||
 period==='week' && week.includes(value(row,'birthday')) ||
 period==='month' && value(row,'birthday').slice(0,2)===today.slice(5,7)))
 .sort((a,b)=>period==='week'?week.indexOf(value(a,'birthday'))-week.indexOf(value(b,'birthday')):value(a,'birthday').localeCompare(value(b,'birthday')))
 return <section className="stack">
  <h2>{gifts?'Presentes de aniversário':'Aniversariantes'}</h2>
  <div className="button-row">{Object.entries({today:'Hoje',week:'Semana',month:'Mês',year:'Ano'}).map(([id,label])=>
   <button key={id} className={'button '+(period===id?'primary':'secondary')} aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div>
  {gifts&&<div className="toolbar"><label>Ano dos presentes<input type="number" min="1900" max="9999" value={selectedYear || today.slice(0,4)} onChange={e=>setYear(e.target.value)} /></label>
   <label>Situação do presente<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todas</option>{Object.entries(statuses).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>}
  <Collection data={{rows:!gifts&&period==="year"?[{id:"months"}]:rows,savedAt:undefined,error:data.error,loading:data.loading,refresh:data.refresh}} empty="Nenhum aniversariante neste período.">
   {!gifts&&period==="year"?Array.from({length:12},(_,i)=>{const month=String(i+1).padStart(2,"0");return <section key={month} className="stack"><h3>{new Intl.DateTimeFormat("pt-BR",{month:"long",timeZone:"UTC"}).format(new Date("2026-"+month+"-01T12:00:00Z"))}</h3>{rows.filter(r=>value(r,"birthday").startsWith(month)).map(r=><article className="panel member-result" key={r.id}><MemberPhoto path={r.avatar_path} name={value(r,"full_name")}/><strong>{value(r,"full_name")}</strong><span>Dia {value(r,"birthday").slice(3)}</span></article>)}{!rows.some(r=>value(r,"birthday").startsWith(month))&&<p>Nenhum aniversário cadastrado neste mês.</p>}</section>}):<div className="cards">{rows.map(row=>gifts?<Gift key={row.id+year} row={row} year={year} refresh={data.refresh}/>:<article className="panel" key={row.id}><MemberPhoto path={row.avatar_path} name={value(row,"full_name")}/><h3>{value(row,"full_name")}</h3><p>{value(row,"birthday").split("-").reverse().join("/")}</p></article>)}</div>}
  </Collection>
 </section>
}
function Gift({row,year,refresh}:{row:Row;year:number;refresh:()=>void}) {
 const [notes,setNotes]=useState(value(row,'notes'))
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState<{text:string;error:boolean}>()
 async function save(status:string) {
  if(status==='delivered' && !window.confirm('Confirmar que este presente foi entregue?'))return
  if(row.gift_status==='delivered' && status!=='delivered' && !window.confirm('Corrigir a entrega registrada?'))return
  setBusy(true)
  try {
   const {error}=await database().from('birthday_gifts').upsert({
    user_id:row.id,gift_year:year,status,notes:notes.trim()||null,
    delivered_on:status==='delivered'?(value(row,'delivered_on')||new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})):null,
   },{onConflict:'user_id,gift_year'})
   if(error)throw error
   setNotice({text:'Situação do presente atualizada.',error:false})
   refresh()
  } catch(error){setNotice({text:errorMessage(error),error:true})}
  finally{setBusy(false)}
 }
 const phone=value(row,'phone').replace(/\D/g,'')
 return <article className="panel stack">
  <h3>{value(row,'full_name')}</h3><p>{value(row,'birthday').split('-').reverse().join('/')} · {value(row,'church_office')}</p>
  <strong>{statuses[value(row,'gift_status')]}</strong>
  {row.delivered_on?<p>Entregue em {formatDate(value(row,'delivered_on'))} · {value(row,'responsible_name')}</p>:null}
  {phone && <div className="button-row"><a className="button secondary" href={'tel:+'+(phone.length<=11?'55':'')+phone}>Telefonar</a><a className="button secondary" target="_blank" rel="noopener noreferrer" href={'https://wa.me/'+(phone.length<=11?'55':'')+phone}>WhatsApp</a></div>}
  <label>Observações privadas<textarea maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
  <div className="button-row">{Object.entries(statuses).map(([id,label])=><button key={id} className="button secondary" disabled={busy} onClick={()=>void save(id)}>{id==='delivered'?'Marcar como entregue':label}</button>)}</div>
  {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
 </article>
}

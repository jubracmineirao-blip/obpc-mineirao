import {MemberPhoto} from './MemberPhoto'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useRpc } from '../lib/rpc-data'
import { useChurchClock } from '../lib/church-clock'
import { useRows,value,type Row } from '../lib/data'
import { formatDate } from '../lib/format'
import { Feedback,Collection } from '../components/ui'
import { Editor } from './Editor'
import { modules } from './modules'
import { database, errorMessage } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

export function SecretaryMetrics() {
 const {today}=useChurchClock()
 const data=useRpc<Record<string,number>>('secretary_metrics',{},{})
 void today
 const labels={members:'Membros cadastrados'}
 if(data.loading)return <Feedback>Carregando indicadores…</Feedback>
 if(data.error)return <Feedback error>{data.error}</Feedback>
 return <div className="metrics">{Object.entries(labels).map(([key,label])=><article className="panel" key={key}><span>{label}</span><strong>{data.data[key] ?? '—'}</strong></article>)}</div>
}

export function SecretaryMembers({approvals=false}:{approvals?:boolean}) {
 const {profile}=useAuth()
 const [search,setSearch]=useState('')
 const [status,setStatus]=useState(approvals?'pending':'')
 const [department,setDepartment]=useState('')
 const [office,setOffice]=useState('')
 const [page,setPage]=useState(0)
 const [selected,setSelected]=useState<Row>()
 const [edit,setEdit]=useState(false)
 const [deleting,setDeleting]=useState(false)
 const [deleteError,setDeleteError]=useState('')
 const [decisionBusy,setDecisionBusy]=useState('')
 const [decisionError,setDecisionError]=useState('')
 async function deleteAccount(){
  if(!selected||deleting||selected.id===profile?.id)return
  const person=value(selected,'full_name')||'este integrante'
  const prompt=selected.role==='admin'
   ? 'Excluir permanentemente a conta de gestor de '+person+'? Os dados vinculados serão removidos e esta ação não pode ser desfeita.'
   : 'Excluir permanentemente a conta de '+person+' e os dados relacionados? Esta ação não pode ser desfeita.'
  if(!window.confirm(prompt))return
  setDeleting(true);setDeleteError('')
  try{const {error}=await database().rpc('admin_delete_member',{target:selected.id});if(error)throw error;setSelected(undefined);setEdit(false);data.refresh()}catch(error){setDeleteError(errorMessage(error))}finally{setDeleting(false)}
 }
 const departments=useRows('departments',{order:'title',ascending:true})
 const data=useRpc<{rows:Row[];total:number}>('secretary_members',{search_text:search,status_filter:status,department_filter:department||null,office_filter:office,page_number:page},{rows:[],total:0})
 const module=modules.find(item=>item.table==='profiles')!
 async function decide(row:Row,nextStatus:'approved'|'rejected'){
  if(decisionBusy||row.status!=='pending')return
  setDecisionBusy(row.id);setDecisionError('')
  try{
   const {data:updated,error}=await database().from('profiles').update({status:nextStatus}).eq('id',row.id).eq('status','pending').select('id').maybeSingle()
   if(error)throw error
   if(!updated)throw new Error('A solicitação não foi atualizada. Atualize a lista e tente novamente.')
   data.refresh()
  }catch(error){setDecisionError(errorMessage(error))}finally{setDecisionBusy('')}
 }
 if(selected)return <div className="stack">
  <button className="text-button" onClick={()=>{setSelected(undefined);setEdit(false)}}>Voltar aos membros</button>
  {edit?<Editor module={module} row={selected} onSaved={()=>{setSelected(undefined);setEdit(false);data.refresh()}}/>:<section className="panel stack">
   <MemberPhoto path={approvals&&selected.status==='pending'?selected.avatar_path:selected.share_photo_with_secretary?selected.avatar_path:null} name={value(selected,'full_name')}/><h2>{value(selected,'full_name')}</h2>
   <p>Matrícula {value(selected,'registration_number') || 'a cadastrar'}</p>
   <p>{value(selected,'church_office')}</p><p>Nascimento {formatDate(value(selected,'birth_date')) || 'não informado'}</p>
   <p>Ingresso {formatDate(value(selected,'joined_on')) || 'não informado'}</p>
   {(value(selected,'phone') || value(selected,'email')) ? <p>{[value(selected,'email'),value(selected,'phone')].filter(Boolean).join(' · ')}</p> : <p>Solicitação pelo aplicativo, sem e-mail ou telefone.</p>}
   <p>Solicitado em {formatDate(value(selected,'created_at'),true) || 'data indisponível'}</p>
   <button className="button primary" onClick={()=>setEdit(true)}>Editar informações e permissões</button>
   <Link className="text-button" to="/app/painel/department_members">Gerenciar vínculos com departamentos</Link>
   {deleteError&&<Feedback error>{deleteError}</Feedback>}
   {selected.id!==profile?.id&&<button className="button danger" disabled={deleting} onClick={()=>void deleteAccount()}>{deleting?"Excluindo conta...":selected.role==='admin'?'Excluir conta de gestor':'Excluir conta'}</button>}
  </section>}
 </div>
 return <section className="stack">
  <h2>{approvals?'Aprovações':'Membros'}</h2>
  <label>Buscar por nome ou matrícula<input type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} /></label>
  <details><summary>Filtros avançados</summary><div className="toolbar">
   <label>Situação<select value={status} onChange={e=>{setStatus(e.target.value);setPage(0)}}><option value="">Todas</option>{Object.entries({pending:'Pendente',approved:'Aprovado',blocked:'Bloqueado',rejected:'Recusado'}).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   <label>Departamento<select value={department} onChange={e=>{setDepartment(e.target.value);setPage(0)}}><option value="">Todos</option>{departments.rows.map(row=><option key={row.id} value={row.id}>{value(row,'title')}</option>)}</select></label>
   <label>Cargo eclesiástico<input value={office} onChange={e=>{setOffice(e.target.value);setPage(0)}} /></label>
  </div></details>
  <p>{data.data.total} resultados · Ordem alfabética</p>
  {decisionError&&<Feedback error>{decisionError}</Feedback>}
  <Collection data={{rows:data.data.rows,savedAt:undefined,error:data.error,loading:data.loading,refresh:data.refresh}} empty="Nenhum integrante encontrado.">
   <div className="stack">{data.data.rows.map(row=><article key={row.id} className="panel stack">
    <button className="member-result" onClick={()=>setSelected(row)}>
     <MemberPhoto path={approvals&&row.status==='pending'?row.avatar_path:row.share_photo_with_secretary?row.avatar_path:null} name={value(row,'full_name')}/><strong>{value(row,'full_name')}</strong><span>Solicitado em {formatDate(value(row,'created_at'),true) || 'data indisponível'}</span>{approvals&&row.status==='pending'&&<span>Nascimento {formatDate(value(row,'birth_date'))||'não informado'}</span>}<span>{[value(row,'email'),value(row,'phone')].filter(Boolean).join(' · ') || 'Solicitação pelo aplicativo'}</span>
    </button>
    {approvals&&row.status==='pending'&&<div className="button-row"><button className="button primary compact" disabled={!!decisionBusy} onClick={()=>void decide(row,'approved')}>{decisionBusy===row.id?'Salvando…':'Aprovar'}</button><button className="button secondary compact" disabled={!!decisionBusy} onClick={()=>void decide(row,'rejected')}>Recusar</button></div>}
   </article>)}</div>
  </Collection>
  <div className="button-row"><button className="button secondary" disabled={page===0} onClick={()=>setPage(page-1)}>Anterior</button>
   <span>Página {page+1}</span><button className="button secondary" disabled={(page+1)*30>=data.data.total} onClick={()=>setPage(page+1)}>Próxima</button></div>
 </section>
}

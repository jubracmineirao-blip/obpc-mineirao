import {MemberPhoto} from './MemberPhoto'
import { useState } from 'react'
import { useRpc } from '../lib/rpc-data'
import { useRows,value,type Row,notifyContentChange } from '../lib/data'
import { formatDate } from '../lib/format'
import { Feedback,Collection } from '../components/ui'
import { Editor } from './Editor'
import { modules } from './modules'
import { database, errorMessage } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

export function SecretaryMembersCount() {
 const data=useRpc<Record<string,number>>('secretary_metrics',{},{})
 if(data.loading)return <span className="admin-member-count muted">Carregando total de membros…</span>
 if(data.error)return <span className="admin-member-count muted">Total de membros indisponível</span>
 return <span className="admin-member-count"><strong>{data.data.members ?? '—'}</strong> membros cadastrados</span>
}

function MemberDepartmentRoles({memberId, departments}:{memberId:string; departments:Row[]}) {
 const assignments=useRows('department_members',{eq:['user_id',memberId],select:'*,departments(title)',order:'created_at',ascending:true})
 const [departmentId,setDepartmentId]=useState('')
 const [role,setRole]=useState('member')
 const [canDelete,setCanDelete]=useState(false)
 const [edits,setEdits]=useState<Record<string,{role:string;canDelete:boolean}>>({})
 const [busy,setBusy]=useState('')
 const [notice,setNotice]=useState('')
 const options=departments.filter((item)=>!assignments.rows.some((assignment)=>value(assignment,'department_id')===item.id))
 async function save(id:string,values:{department_id:string;role:string;can_delete:boolean}) {
  if(busy)return
  setBusy(id);setNotice('')
  try{
   const query=database().from('department_members')
   const {error}=id==='new'
    ? await query.upsert({department_id:values.department_id,user_id:memberId,role:values.role,can_delete:values.can_delete},{onConflict:'department_id,user_id'})
    : await query.update({role:values.role,can_delete:values.can_delete}).eq('id',id)
   if(error){if(error.code==='23505')throw new Error('Este departamento já possui alguém nessa função de liderança.');throw error}
   setNotice('Função no departamento salva.')
   if(id==='new'){setDepartmentId('');setRole('member');setCanDelete(false)}else setEdits((previous)=>{const next={...previous};delete next[id];return next})
   assignments.refresh();notifyContentChange('department_members')
  }catch(error){setNotice(error instanceof Error?error.message:errorMessage(error))}finally{setBusy('')}
 }
 async function remove(id:string){
  if(busy||!window.confirm('Remover este vínculo com o departamento?'))return
  setBusy(id);setNotice('')
  try{const {error}=await database().from('department_members').delete().eq('id',id);if(error)throw error;setNotice('Vínculo removido.');assignments.refresh();notifyContentChange('department_members')}
  catch(error){setNotice(error instanceof Error?error.message:errorMessage(error))}finally{setBusy('')}
 }
 return <section className="panel stack">
  <h3>Funções nos departamentos</h3>
  <p className="muted">Líder e vice-líder recebem gestão somente no departamento selecionado. Isso não concede administração geral do aplicativo.</p>
  {assignments.error&&<Feedback error>{assignments.error}</Feedback>}
  {assignments.rows.map((item)=>{
   const id=value(item,'id');const draft=edits[id]??{role:value(item,'role')||'member',canDelete:Boolean(item.can_delete)}
   const department=(item.departments as {title?:string}|undefined)?.title||'Departamento'
   return <article className="stack" key={id}>
    <strong>{department}</strong>
    <label>Função<select value={draft.role} onChange={(event)=>setEdits((previous)=>({...previous,[id]:{...draft,role:event.target.value,canDelete:event.target.value==='vice'&&draft.canDelete}}))}><option value="member">Integrante</option><option value="leader">Líder</option><option value="vice">Vice-líder</option></select></label>
    {draft.role==='vice'&&<label className="checkbox"><input type="checkbox" checked={draft.canDelete} onChange={(event)=>setEdits((previous)=>({...previous,[id]:{...draft,canDelete:event.target.checked}}))}/>Autorizar exclusão de conteúdo neste departamento</label>}
    <div className="button-row"><button className="button primary compact" disabled={Boolean(busy)} onClick={()=>void save(id,{department_id:value(item,'department_id'),role:draft.role,can_delete:draft.role==='vice'&&draft.canDelete})}>{busy===id?'Salvando…':'Salvar função'}</button><button className="button danger compact" disabled={Boolean(busy)} onClick={()=>void remove(id)}>Remover vínculo</button></div>
   </article>
  })}
  {!assignments.loading&&assignments.rows.length===0&&<p className="muted">Ainda não há vínculo com departamento.</p>}
  {options.length>0&&<div className="panel stack">
   <h4>Adicionar a um departamento</h4>
   <label>Departamento<select value={departmentId} onChange={(event)=>setDepartmentId(event.target.value)}><option value="">Selecione</option>{options.map((item)=><option key={item.id} value={item.id}>{value(item,'title')}</option>)}</select></label>
   <label>Função<select value={role} onChange={(event)=>{setRole(event.target.value);if(event.target.value!=='vice')setCanDelete(false)}}><option value="member">Integrante</option><option value="leader">Líder</option><option value="vice">Vice-líder</option></select></label>
   {role==='vice'&&<label className="checkbox"><input type="checkbox" checked={canDelete} onChange={(event)=>setCanDelete(event.target.checked)}/>Autorizar exclusão de conteúdo neste departamento</label>}
   <button className="button primary" disabled={!departmentId||Boolean(busy)} onClick={()=>void save('new',{department_id:departmentId,role,can_delete:role==='vice'&&canDelete})}>{busy==='new'?'Salvando…':'Adicionar função'}</button>
  </div>}
  {notice&&<p role="status">{notice}</p>}
 </section>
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
   <button className="button primary" onClick={()=>setEdit(true)}>Editar informações e acesso geral</button>
   <MemberDepartmentRoles memberId={selected.id} departments={departments.rows}/>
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

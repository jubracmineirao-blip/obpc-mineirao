import { useEffect, useState } from 'react'
import { database, errorMessage } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { notifyContentChange, type Row } from '../lib/data'
import { Feedback } from '../components/ui'

type DepartmentPlan={title:string;source:string;logo:string;leadership:string|null;vice:string|null;photos:string[];photosOnly?:boolean;replaceExternalPhotos?:boolean}
type ActionPlan={title:string;source:string;description:string;status:string;month:string;cover:string;photos:string[]}
type Plan={version:string;church:{logo:string;banner:string;pastors:string};departments:DepartmentPlan[];actions:ActionPlan[];missing:string[];selectedByDefault?:string[]}
const normalized=(s:string)=>decodeURI(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\/$/,'')
export function ImportContent(){
 const auth=useAuth()
 const [plan,setPlan]=useState<Plan>()
 const [busy,setBusy]=useState(false)
 const [status,setStatus]=useState('')
 const [failure,setFailure]=useState('')
 const [completed,setCompleted]=useState(false)
 const [selected,setSelected]=useState<string[]>([])
 useEffect(()=>{void fetch('/importacao-site/plano.json').then(r=>{if(!r.ok)throw Error('Inventário indisponível.');return r.json()}).then((p:Plan)=>{setPlan(p);setSelected(p.selectedByDefault?.length ? p.selectedByDefault : ['church',...p.departments.map(d=>d.title),...p.actions.map(a=>a.month)])}).catch(()=>setFailure('Não foi possível carregar o inventário.'))},[])
 if(auth.profile?.role!=='admin'||auth.profile.status!=='approved')return <Feedback error>A importação exige administrador aprovado.</Feedback>
 const client=database()
 async function upload(local:string,folder:string){
  const response=await fetch(local)
  if(!response.ok)throw Error('Arquivo indisponível: '+local)
  const bytes=new Uint8Array(await response.arrayBuffer())
  const png=bytes[0]===137&&bytes[1]===80, jpeg=bytes[0]===255&&bytes[1]===216, webp=String.fromCharCode(...bytes.slice(8,12))==='WEBP'
  if(!png&&!jpeg&&!webp)throw Error('Formato de imagem não reconhecido: '+local)
  const type=png?'image/png':jpeg?'image/jpeg':'image/webp',ext=png?'png':jpeg?'jpg':'webp'
  const path='importacao/'+plan!.version+'/'+folder+'/'+local.split('/').pop()!.replace(/\.[^.]+$/,'.'+ext)
  const {error}=await client.storage.from('church-images').upload(path,new Blob([bytes],{type}),{contentType:type,upsert:false})
  if(error&&String((error as {statusCode?:string}).statusCode)!=='409'&&!/already exists/i.test(error.message))throw error
  return client.storage.from('church-images').getPublicUrl(path).data.publicUrl
 }
 async function update(table:string,id:string,payload:Record<string,unknown>){
  const {error}=await client.from(table).update(payload).eq('id',id).select('id').single()
  if(error)throw error
  notifyContentChange(table)
 }
 async function album(title:string,department:string,photos:string[],folder:string,preferredId?:string,replaceExternalPhotos=false){
  if(!photos.length)return preferredId||null
  const {data:found,error:readError}=preferredId?{data:[],error:null}:await client.from('gallery').select('id').eq('title',title).eq('department_id',department).limit(1)
  if(readError)throw readError
  let id=preferredId||(found?.[0]?.id as string|undefined)
  if(!id){const {data,error}=await client.from('gallery').insert({title,category:'Departamentos',department_id:department,is_public:true}).select('id').single();if(error)throw error;id=data.id}
  const {data:existing,error}=await client.from('gallery_photos').select('id,image_url,storage_path').eq('gallery_id',id!)
  if(error)throw error
  const stale=(existing||[]).filter(row=>{
   if(!replaceExternalPhotos||row.storage_path||typeof row.image_url!=='string')return false
   return row.image_url.startsWith('https://sites.google.com/sitesv-images-rt/')||/storage\/v1\/object\/public\/church-images\/importacao\/2026-12-19\/departamentos\/(?:louvor|intercessao|culto-no-lar)\//i.test(row.image_url)
  })
  const staleIds=stale.map(row=>row.id as string)
  if(staleIds.length){const {error:deleteError}=await client.from('gallery_photos').delete().eq('gallery_id',id!).in('id',staleIds);if(deleteError)throw deleteError}
  const staleSet=new Set(staleIds)
  const seen=new Set((existing||[]).filter(row=>!staleSet.has(row.id as string)).map(row=>row.image_url))
  for(const [index,local] of photos.entries()){
   setStatus('Enviando foto '+(index+1)+' de '+photos.length+' de '+title+'...')
   const image_url=await upload(local,folder)
   if(seen.has(image_url))continue
   const {error}=await client.from('gallery_photos').insert({gallery_id:id,image_url,caption:title})
   if(error)throw error
   seen.add(image_url)
  }
  notifyContentChange('gallery');notifyContentChange('gallery_photos');return id
 }
 async function run(){
  if(!plan||busy)return
  setBusy(true);setFailure('');setCompleted(false)
  const checkpointKey='obpc-import:'+plan.version+':v2:'+location.host+':'+auth.profile!.id
  let done:string[]=[]
  try{
   done=JSON.parse(localStorage.getItem(checkpointKey)||'[]')
   const {data:church,error:churchError}=await client.from('church_settings').select('*').single()
   const {data:departments,error:deptError}=await client.from('departments').select('*')
   const {data:actions,error:actionsError}=await client.from('social_actions').select('*')
   const selectedDepartmentIds=(departments||[]).filter(d=>plan.departments.some(item=>selected.includes(item.title)&&normalized(d.title)===normalized(item.title))).map(d=>d.id as string)
   let backupGalleries:Row[]=[]
   let backupPhotos:Row[]=[]
   if(selectedDepartmentIds.length){
    const {data,error}=await client.from('gallery').select('*').in('department_id',selectedDepartmentIds)
    if(error)throw error
    backupGalleries=data||[]
    const ids=backupGalleries.map(item=>item.id as string).filter(Boolean)
    if(ids.length){const {data:photos,error:photoError}=await client.from('gallery_photos').select('*').in('gallery_id',ids);if(photoError)throw photoError;backupPhotos=photos||[]}
   }
   if(churchError||deptError||actionsError)throw churchError||deptError||actionsError
   // Save affected department albums before replacing old external photo links.
   const backup=URL.createObjectURL(new Blob([JSON.stringify({church,departments,actions,gallery:backupGalleries,gallery_photos:backupPhotos},null,2)],{type:'application/json'}))
   const link=document.createElement('a');link.href=backup;link.download='obpc-conteudos-antes-importacao.json';link.click();setTimeout(()=>URL.revokeObjectURL(backup),30000)
   const mark=(key:string)=>{done.push(key);localStorage.setItem(checkpointKey,JSON.stringify(done))}
   if(selected.includes('church')&&!done.includes('church')){
    setStatus('Importando logo, fachada e fotografia dos pastores…')
    await update('church_settings',church.id,{circular_logo_url:await upload(plan.church.logo,'institucional'),logo_url:await upload(plan.church.logo,'institucional'),banner_url:await upload(plan.church.banner,'institucional'),pastors_image_url:await upload(plan.church.pastors,'institucional')})
    mark('church')
   }
   for(const item of plan.departments){
    if(!selected.includes(item.title)||done.includes(item.title))continue
    const row=departments!.find(d=>normalized(d.title)===normalized(item.title))
    if(!row)throw Error('Departamento não encontrado: '+item.title)
    setStatus('Importando '+item.title+'…')
    const folder='departamentos/'+normalized(item.title).replace(/[^a-z0-9]+/g,'-')
    if(!item.photosOnly){
     const payload:Record<string,unknown>={image_url:await upload(item.logo,folder)}
     if(item.leadership)payload.leadership_image_url=await upload(item.leadership,folder)
     if(item.vice)payload.vice_image_url=await upload(item.vice,folder)
     await update('departments',row.id,payload)
    }
    const {data:existingAlbums,error:galleryError}=await client.from('gallery').select('id').eq('department_id',row.id).eq('is_public',true).order('created_at',{ascending:true}).limit(1)
    if(galleryError)throw galleryError
    const albumPhotos=[item.leadership,item.vice,...item.photos].filter((photo):photo is string=>Boolean(photo))
    await album('Momentos de '+item.title+' · acervo oficial',row.id,albumPhotos,folder,existingAlbums?.[0]?.id as string|undefined,item.replaceExternalPhotos)
    mark(item.title)
   }
   const social=departments!.find(d=>d.is_social)
   for(const item of plan.actions){
    if(!selected.includes(item.month)||done.includes(item.month))continue
    if(!social)throw Error('Departamento de Ação Social não encontrado.')
    setStatus('Importando histórico de '+item.month.slice(0,7)+'…')
    const folder='acao-social/'+item.month.slice(0,7)
    const image_url=await upload(item.cover,folder)
    const row=actions!.find(a=>a.source_url&&normalized(a.source_url)===normalized(item.source))
    const gallery_id=await album(item.title,social.id,item.photos,folder,row?.gallery_id as string|undefined)
    const payload={title:item.title,description:item.description,status:item.status,month_key:item.month,image_url,...(gallery_id?{gallery_id}:{})}
    if(row)await update('social_actions',row.id,payload)
    else{const {error}=await client.from('social_actions').insert({...payload,source_url:item.source});if(error)throw error}
    mark(item.month)
   }
   notifyContentChange('social_actions')
   setCompleted(true);setStatus('Importação concluída para os itens selecionados. Os arquivos agora estão no Supabase Storage.')
  }catch(error){setFailure(error instanceof Error?error.message:errorMessage(error));setStatus('Importação interrompida. Os itens concluídos foram preservados; você pode continuar de onde parou.')}
  finally{setBusy(false)}
 }
 return <section className="stack"><h2>Importar conteúdos oficiais</h2>
 <p>Acervo conferido do site oficial. Escolha os conteúdos e importe os arquivos para o armazenamento do aplicativo. Um backup dos registros será baixado antes da primeira alteração.</p>
 <p>Os itens já concluídos nesta sessão de importação não serão substituídos novamente. Os nomes dos pastores, líderes e as datas exatas já cadastradas serão preservados.</p>
 <p>Mantenha esta p&#225;gina aberta at&#233; aparecer a confirma&#231;&#227;o de conclus&#227;o.</p>
 {plan&&<><div className="panel stack">{[['church','Logo, fachada e pastores'],...plan.departments.map(d=>[d.title,d.title]),...plan.actions.map(a=>[a.month,a.month.slice(0,7)+' · '+a.title])].map(([id,label])=><label key={id} className="checkbox"><input type="checkbox" disabled={busy} checked={selected.includes(id)} onChange={e=>setSelected(old=>e.target.checked?[...old,id]:old.filter(v=>v!==id))}/>{label}</label>)}</div>
 <details className="panel"><summary>Conteúdos ausentes ou sem confirmação</summary><ul>{plan.missing.map(text=><li key={text}>{text}</li>)}</ul></details>
 <button className="button primary" disabled={busy||!selected.length||completed} onClick={()=>void run()}>{busy?'Importando…':completed?'Importação concluída':'Importar conteúdos selecionados'}</button></>}
 {status&&<Feedback>{status}</Feedback>}{failure&&<Feedback error>{failure}</Feedback>}
 </section>
}

import {createContext,useContext,type ReactNode} from 'react'
import {Bell} from 'lucide-react'
import {Link} from 'react-router-dom'
import {useAuth} from '../auth/AuthProvider'
import {useRows,value,type Row,type Rows} from '../lib/data'
import {database} from '../lib/supabase'
import {Collection,PageHeading} from './ui'
import { Favorites } from './Favorites'
export const notificationCategories=['Cultos','Eventos','Avisos','Departamentos','Louvor','Ensaios','Escalas','Ação Social','Versículo do dia','Informações administrativas']
const Inbox=createContext<Rows|null>(null)
const unread=(row:Row)=>!Array.isArray(row.notification_reads)||row.notification_reads.length===0
export function NotificationProvider({children}:{children:ReactNode}){
 const {profile}=useAuth()
 const data=useRows(profile?.status==='approved'?'notifications':'',{poll:true,
 select:'id,title,description,related_path,published_at,notification_reads(notification_id)',
 or:'announcement_id.not.is.null,playlist_id.not.is.null,video_id.not.is.null,rehearsal_id.not.is.null,event_id.not.is.null,song_id.not.is.null,social_action_id.not.is.null',
 order:'published_at',limit:100})
 return <Inbox.Provider value={data}>{children}</Inbox.Provider>
}
export function NotificationBell(){const {profile}=useAuth();const data=useContext(Inbox);if(profile?.status!=='approved')return null;const count=data?.rows.filter(unread).length??0;return <Link className="icon-button notification-bell" to="/app/notificacoes" aria-label={count?'Notificações · '+count+' não lidas':'Notificações'}><Bell size={21}/>{count>0&&<span aria-hidden="true">{count}</span>}</Link>}
export function Notifications(){
 const data=useContext(Inbox)
 async function mark(id:string){const {error}=await database().from('notification_reads').upsert({notification_id:id},{onConflict:'notification_id,user_id',ignoreDuplicates:true});if(!error)data?.refresh()}
 return <><PageHeading title="Notificações"/>{data&&<Collection data={data} empty="Nenhuma publicação nova no momento."><div className="stack">{data.rows.map(row=><Link className="panel publication-notification" key={row.id} to={value(row,'related_path')} onClick={()=>void mark(row.id)}><h2>{value(row,'title')}</h2><p className="prose-text">{value(row,'description')}</p><span className="text-button">Abrir conteúdo</span></Link>)}</div></Collection>}<section id="favoritos" className="home-section"><Favorites /></section></>
}





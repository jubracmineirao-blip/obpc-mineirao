import {useState,type FormEvent} from 'react'
import {Collection,Feedback,Player} from './ui'
import {useManagement} from './InlineManagement'
import {database,errorMessage} from '../lib/supabase'
import {notifyContentChange,useRows,value} from '../lib/data'
import {youtubeVideoUrl} from '../lib/worship-playlist'
import {spotifyContentUrl} from '../lib/format'
export function PublishVideo({department,compact=false}:{department:string;compact?:boolean}){
 const {allowed}=useManagement(department)
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState<{text:string;error:boolean}>()
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget,data=new FormData(form),url=youtubeVideoUrl(data.get('url')),rawSpotify=String(data.get('spotify')||'').trim(),spotify=rawSpotify?spotifyContentUrl(rawSpotify,['track','playlist']):undefined;if(!url){setNotice({text:'Cole o link de um vídeo individual do YouTube.',error:true});return}if(rawSpotify&&!spotify){setNotice({text:'Cole um link válido de música ou playlist do Spotify.',error:true});return}setBusy(true);setNotice(undefined);try{const {error}=await database().from('worship_videos').insert({department_id:department,title:String(data.get('title')||'').trim()||'Vídeo do Louvor',youtube_url:url,spotify_url:spotify?.url??null,category:'Vídeo oficial',description:String(data.get('description')||'').trim()||null});if(error)throw error;notifyContentChange('worship_videos');form.reset();setNotice({text:'Vídeo publicado.',error:false})}catch(error){setNotice({text:errorMessage(error),error:true})}finally{setBusy(false)}}
 if(!allowed)return null
 return <section className="panel stack"><button className={'button '+(compact?'primary':'secondary')} aria-expanded={open} onClick={()=>setOpen(!open)}>{compact?'Vídeo':open?'Fechar publicação de vídeo':'Publicar vídeo individual'}</button>{open&&<form className="stack" onSubmit={submit}><label>Link do vídeo do YouTube<input name="url" type="url" required maxLength={512}/></label><label>Link relacionado do Spotify (opcional)<input name="spotify" type="url" maxLength={512}/></label><label>Título (opcional)<input name="title" maxLength={120}/></label><label>Orientação (opcional)<textarea name="description" maxLength={2000}/></label><button className="button primary" disabled={busy}>{busy?'Publicando…':'Publicar vídeo'}</button></form>}{notice&&<Feedback error={notice.error}>{notice.text}</Feedback>}</section>
}
export function DepartmentVideos({department}:{department:string}){
 const data=useRows('worship_videos',{poll:true,eq:['department_id',department],order:'position',ascending:true})
 return <section className="home-section stack"><h2>Vídeos para o ensaio</h2><Collection data={data} empty="Nenhum vídeo individual publicado."><div className="cards">{data.rows.map(row=><article className="panel stack" key={row.id}><h3>{value(row,'title')}</h3>{row.description?<p>{value(row,'description')}</p>:null}<Player url={row.youtube_url} label={value(row,'title')}/>{row.spotify_url?<Player url={row.spotify_url} label={`${value(row,'title')} no Spotify`} spotify/>:null}</article>)}</div></Collection></section>
}




import {useParams,Link} from 'react-router-dom'
import {useRows,value} from '../lib/data'
import {Collection,Image,PageHeading,Player} from '../components/ui'
import {PlaylistPlayer} from '../components/WorshipTools'
import {formatDate} from '../lib/format'
const sources=['announcements','worship_playlists','worship_videos','rehearsals','events','worship_songs','social_actions']
export function Publication(){
 const {table,id}=useParams()
 const data=useRows(sources.includes(table||'')?table!:'',{eq:['id',id||''],limit:1,poll:true})
 const row=data.rows[0]
 return <><PageHeading title="Publicação"/><Collection data={data} empty="Esta publicação não está mais disponível ou seu perfil não tem acesso."><article className="panel stack"><h2>{value(row,'title')||'Publicação da igreja'}</h2><Image url={row?.image_url} className="wide-image"/><p className="prose-text">{value(row,'description')}</p>{row?.starts_at?<p>{formatDate(value(row,'starts_at'),true)} · {value(row,'location')}</p>:null}{row?.cancelled?<p>Programação cancelada.</p>:null}{row?.youtube_url?(table==='worship_playlists'?<PlaylistPlayer url={row.youtube_url}/>:<Player url={row.youtube_url} label={value(row,'title')}/>):null}</article></Collection><Link className="text-button" to="/app/notificacoes">Voltar às notificações</Link></>
}

import {useAuth} from '../auth/AuthProvider'
import {useManagement} from './InlineManagement'
import { PlaylistPlayer, SongPractice } from './WorshipTools'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, ListMusic } from 'lucide-react'
import { Collection, External, Feedback, Image, Player } from './ui'
import { useChurchClock } from '../lib/church-clock'
import { notifyContentChange, useRows, value, type Row } from '../lib/data'
import { formatDate, spotifyContentUrl } from '../lib/format'
import { database, errorMessage } from '../lib/supabase'
import { youtubePlaylistUrl, youtubeVideoThumbnail } from '../lib/worship-playlist'

export function WorshipPlaylist({ department }: { department: Row }) {
  const {allowed}=useManagement(department.id)
  const auth=useAuth()
  const canDelete=allowed && (auth.profile?.role==='admin' || auth.assignments.some(a=>a.department_id===department.id && (a.role==='leader' || (a.role==='vice' && a.can_delete))))
  const [deleting,setDeleting]=useState(false),[deleteError,setDeleteError]=useState('')
  const current = value(department,'current_playlist_id')
  const playlist = useRows(current ? 'worship_playlists' : '',{ poll:true,eq:['id',current],limit:1 })
  const tracks = useRows(current ? 'worship_playlist_songs' : '',{
    eq:['playlist_id',current],select:'id,position,worship_songs(id,title,artist,youtube_url)',order:'position',ascending:true,
  })
  const { now } = useChurchClock()
  const minute = new Date(Math.floor(now/60000)*60000).toISOString()
  const rehearsals = useRows('rehearsals',{ eq:['department_id',department.id],gte:['starts_at',minute],order:'starts_at',ascending:true,limit:4 })
  const notices = useRows('announcements',{ eq:['department_id',department.id],lte:['published_at',minute],order:'published_at',limit:3 })
  const next = rehearsals.rows.find((row) => !row.cancelled && Date.parse(value(row,'starts_at')) >= now)
  const active = playlist.rows[0]
  const songs = tracks.rows.flatMap((item) => (item.worship_songs as Row | null) ?? [])
  const cover = active?.image_url || songs.map((song) => youtubeVideoThumbnail(song.youtube_url)).find(Boolean)
  return <section className="panel stack playlist-card" aria-label="Estamos ensaiando">
    <h2><ListMusic size={23} aria-hidden="true" /> Estamos ensaiando</h2>
    <Collection data={playlist} empty="A liderança ainda não definiu uma playlist.">
      <Image url={cover} className="playlist-cover" /><h3>{value(active,'title')}</h3>
      {active?.description ? <p className="prose-text">{value(active,'description')}</p> : null}
      <PlaylistPlayer url={active?.youtube_url} />
      {active?.spotify_url ? <Player url={active.spotify_url} label={value(active,'title') || 'Playlist do Spotify'} spotify /> : null}
      {allowed&&active&&<div className="button-row"><button className="button secondary" onClick={()=>{const panel=document.getElementById("gestao-departamento") as HTMLDetailsElement|null;if(panel){panel.open=true;panel.scrollIntoView({block:"start"})}}}>Editar publicações</button>{canDelete&&<button className="button danger" disabled={deleting} onClick={async()=>{if(!confirm("Excluir esta playlist?"))return;setDeleting(true);setDeleteError("");try{const {error}=await database().from("worship_playlists").delete().eq("id",active.id).select("id").single();if(error)throw error;notifyContentChange("worship_playlists");notifyContentChange("departments")}catch(error){setDeleteError(errorMessage(error))}finally{setDeleting(false)}}}>Excluir playlist</button>}</div>}
      {deleteError&&<Feedback error>{deleteError}</Feedback>}
      {active?.preparation_due ? <p>Preparar até {formatDate(value(active,'preparation_due'))}</p> : null}
      {(songs.length > 0 || tracks.error) && <Collection data={{...tracks,rows:songs}} empty="Nenhum louvor selecionado nesta playlist.">
        <ol className="simple-list ordered">{songs.map((song) => <li key={song.id}>
          <Link to={'/app/louvor?musica=' + song.id}>{value(song,'title')}</Link>
          {song.artist ? <span> · {value(song,'artist')}</span> : null}<SongPractice song={song.id} />
        </li>)}</ol>
      </Collection>}
    </Collection>
    {next && <p className="playlist-rehearsal"><CalendarClock size={20} aria-hidden="true" /><span><strong>Próximo ensaio</strong><br />{value(next,'title')} · {formatDate(value(next,'starts_at'),true)}</span></p>}
    {allowed && notices.rows.length > 0 && <div className="stack"><h3>Avisos da liderança</h3><ul className="simple-list">
      {notices.rows.filter((item) => !item.archived).map((item) => <li key={item.id}><strong>{value(item,'title')}</strong>{item.description ? <p className="prose-text">{value(item,'description')}</p> : null}</li>)}
    </ul></div>}
  </section>
}

export function ActivatePlaylist({ department }: { department: Row }) {
  const current = value(department,'current_playlist_id')
  const existing = useRows(current ? 'worship_playlists' : '',{eq:['id',current],limit:1})
  const [status,setStatus] = useState<{ text:string; error:boolean }>()
  const [busy,setBusy] = useState(false)

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const rawYoutube = String(form.get('youtube') ?? '').trim()
    const rawSpotify = String(form.get('spotify') ?? '').trim()
    const link = rawYoutube ? youtubePlaylistUrl(rawYoutube) : null
    const spotify = rawSpotify ? spotifyContentUrl(rawSpotify, ['playlist']) : null
    if (rawYoutube && !link) {
      setStatus({text:'Cole um link válido de playlist do YouTube.',error:true})
      return
    }
    if (rawSpotify && !spotify) {
      setStatus({text:'Cole um link válido de playlist do Spotify.',error:true})
      return
    }
    if (!link && !spotify) {
      setStatus({text:'Informe o link da playlist do YouTube, do Spotify ou os dois.',error:true})
      return
    }
    setBusy(true)
    setStatus(undefined)
    try {
      const { error } = await database().rpc('publish_worship_link',{
        target:department.id,youtube_link:link,spotify_link:spotify?.url ?? null,guidance:String(form.get('guidance') ?? '').trim() || null,
      })
      if (error) throw error
      notifyContentChange('worship_playlists')
      notifyContentChange('departments')
      setStatus({text:'Playlist publicada em Estamos ensaiando.',error:false})
    } catch (error) { setStatus({text:errorMessage(error),error:true}) }
    finally { setBusy(false) }
  }

  return <section className="stack" aria-label="Publicação de playlist">
    <h2>Publicar playlist atual</h2>
    {existing.loading ? <Feedback>Carregando a playlist atual…</Feedback> : <form key={current} onSubmit={publish} className="stack">
      <label>Link da playlist do YouTube (opcional)<input name="youtube" type="url" maxLength={512} defaultValue={value(existing.rows[0],'youtube_url')} /></label>
      <label>Link da playlist do Spotify (opcional)<input name="spotify" type="url" maxLength={512} defaultValue={value(existing.rows[0],'spotify_url')} /></label>
      <label>Orientação (opcional)<textarea name="guidance" rows={3} maxLength={2000} defaultValue={value(existing.rows[0],'description')} /></label>
      <button className="button primary" disabled={busy}>{busy ? 'Publicando…' : 'Publicar playlist'}</button>
    </form>}
    {status && <Feedback error={status.error}>{status.text}</Feedback>}
  </section>
}

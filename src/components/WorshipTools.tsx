import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useRows, value } from '../lib/data'
import { database,errorMessage } from '../lib/supabase'
import { formatDate } from '../lib/format'
import { youtubePlaylistUrl } from '../lib/worship-playlist'
import { Collection,External,Feedback,Image } from './ui'

export function PlaylistPlayer({ url }: {url:unknown}) {
  const [open,setOpen] = useState(false)
  const canonical = youtubePlaylistUrl(url)
  if (!canonical) return null
  const list = new URL(canonical).searchParams.get('list')!
  return <div className="stack">
    <div className="button-row"><button className="button secondary" onClick={() => setOpen(!open)}>{open ? 'Fechar player' : 'Assistir à playlist'}</button><External url={canonical}>Abrir no YouTube</External></div>
    {open && <iframe title="Playlist de louvores no YouTube" className="playlist-player" src={'https://www.youtube-nocookie.com/embed/videoseries?list=' + encodeURIComponent(list)} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
  </div>
}

export function PlaylistLibrary({ department, simple=false }: {department:string;simple?:boolean}) {
  const data = useRows('worship_playlists',{poll:true,eq:['department_id',department],order:"published_at",select:'*,events(title),worship_playlist_songs(count)'})
  const [history,setHistory] = useState(false)
  const rows = data.rows.filter((row) => history ? row.state==='archived' || (row.scheduled_on && String(row.scheduled_on) < new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})) : row.state==='published')
  return <section className="stack">
    {!simple && <label className="checkbox"><input type="checkbox" checked={history} onChange={(event) => setHistory(event.target.checked)} /> Histórico de repertórios</label>}
    <Collection data={{...data,rows}} empty="Nenhum repertório disponível."><div className="cards">
      {rows.map((row) => <article className="panel stack" key={row.id}><Image url={row.image_url} className="playlist-cover" /><h3>{value(row,'title')}</h3>
        <p>{(row.events as {title?:string}|null)?.title} {formatDate(value(row,'scheduled_on'))}</p>
        <p className="prose-text">{value(row,'description')}</p>
        {row.preparation_due ? <p>Preparar até {formatDate(value(row,'preparation_due'))}</p> : null}
        {!simple && <p>{(row.worship_playlist_songs as {count:number}[]|null)?.[0]?.count || 0} músicas cadastradas individualmente</p>}
        <PlaylistPlayer url={row.youtube_url} />
        <small>Publicado em {formatDate(value(row,'published_at') || value(row,'created_at'))}</small>
      </article>)}
    </div></Collection>
  </section>
}

export function SongPractice({ song }: {song:string}) {
  const { profile } = useAuth()
  const data = useRows(profile ? 'song_practice' : '',{eq:['song_id',song]})
  const row = data.rows.find((item) => item.user_id===profile?.id)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  async function save(state:string) {
    setBusy(true)
    try {
      const table = database().from('song_practice')
      const result = row ? await table.update({state}).eq('id',row.id) : await table.insert({song_id:song,state})
      if(result.error) throw result.error
      data.refresh()
    } catch(error) {setError(errorMessage(error))}
    finally {setBusy(false)}
  }
  return <label>Minha preparação<select disabled={busy || data.loading || !!data.error} value={value(row,'state') || 'new'} onChange={(event) => void save(event.target.value)}>
    <option value="new">Ainda não pratiquei</option><option value="practicing">Estou praticando</option><option value="practiced">Já pratiquei</option>
  </select>{(error || data.error) && <Feedback error>{error || data.error}</Feedback>}</label>
}

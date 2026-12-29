import { Link } from 'react-router-dom'
import { useRows,value } from '../lib/data'
import { formatDate } from '../lib/format'
import { Collection } from './ui'

export function EventSetlists() {
  const data = useRows('event_songs',{order:'position',ascending:true,select:'*,events(title,starts_at),worship_songs(title,musical_key)'})
  const grouped = new Map<string,typeof data.rows>()
  for (const row of data.rows) {
    const id = value(row,'event_id')
    if (row.events && row.worship_songs) grouped.set(id,[...(grouped.get(id) ?? []),row])
  }
  return <Collection data={data} empty="Nenhum repertório de culto publicado."><div className="cards">
    {[...grouped.entries()].sort(([,a],[,b]) => String((b[0].events as {starts_at:string}).starts_at).localeCompare(String((a[0].events as {starts_at:string}).starts_at))).map(([id,rows]) => {
      const event = rows[0].events as {title:string;starts_at:string}
      return <article className="panel stack" key={id}>
        <h3><Link to={'/app/agenda/' + id}>{event.title}</Link></h3><p>{formatDate(event.starts_at,true)}</p>
        <ol className="simple-list ordered">{rows.map((row) => {
          const song = row.worship_songs as {title:string;musical_key?:string}
          return <li key={row.id}><Link to={'/app/louvor?musica=' + value(row,'song_id')}>{song.title}</Link>{song.musical_key && ' · ' + song.musical_key}</li>
        })}</ol>
      </article>
    })}
  </div></Collection>
}

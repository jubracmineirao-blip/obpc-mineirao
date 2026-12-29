import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { External, Collection, Image, PageHeading, Player } from '../components/ui'
import { FavoriteButton } from '../components/Favorites'
import { useRows, value, type Row } from '../lib/data'
import { formatDate, youtubeEmbed } from '../lib/format'
import { downloadEvent } from '../lib/events'

function verified(row: Row, now: number) {
  const timestamp = new Date(value(row,'live_verified_at')).getTime()
  return timestamp <= now && now - timestamp < 180000
}
function useLiveRows() {
  const rows = useRows('streams',{eq:['visible',true],order:'starts_at',limit:60})
  const [now,setNow] = useState(Date.now)
  const {refresh} = rows
  useEffect(() => {
    const timer = window.setInterval(() => { setNow(Date.now()); if (!document.hidden && navigator.onLine) refresh() },60000)
    return () => window.clearInterval(timer)
  },[refresh])
  return { rows, now }
}

export function LiveStatus() {
  const {rows,now} = useLiveRows()
  const active = rows.rows.find((row) => verified(row,now))
  return active ? <section className="panel live-home"><h2 className="live-label"><span aria-hidden="true" /> ESTAMOS AO VIVO</h2><h3>{value(active,"title")}</h3><Player url={active.youtube_url} label={value(active,"title")} /><External url={active.youtube_url}>Assistir no YouTube</External></section> : null
}

function StreamCard({ item, now }: { item: Row; now: number }) {
  const title = value(item,'title')
  const start = value(item,'starts_at')
  const video = youtubeEmbed(item.youtube_url)?.split('/').pop()
  return <article className="panel record-card">
    {video && <Image url={'https://i.ytimg.com/vi/' + video + '/hqdefault.jpg'} className="card-image" />}
    {verified(item,now) && <p className="live-label"><span aria-hidden="true" /> Ao vivo</p>}
    <h3>{title}</h3><p>{formatDate(start,true)}</p><p className="prose-text">{value(item,'description')}</p>
    <Player url={item.youtube_url} label={title} />
    <div className="button-row">
      {video && <External url={'https://www.youtube.com/watch?v=' + video}>Assistir no YouTube</External>}
      <FavoriteButton kind="stream_id" id={item.id} />
      {new Date(start).getTime() > now && <button className="button secondary" onClick={() => downloadEvent(item,true)}>Adicionar lembrete ao calendário</button>}
    </div>
  </article>
}

export function Live() {
  const {rows,now} = useLiveRows()
  const [params] = useSearchParams()
  const [search,setSearch] = useState('')
  const info = useRows('church_settings',{limit:1})
  const query = search.trim().toLocaleLowerCase('pt-BR')
  const filtered = rows.rows.filter((row) =>
    !query || value(row,'title').toLocaleLowerCase('pt-BR').includes(query))
  const active = rows.rows.filter((row) => verified(row,now) && youtubeEmbed(row.youtube_url))
  const later = filtered.filter((row) => !verified(row,now) && new Date(value(row,'starts_at')).getTime() > now)
  const older = filtered.filter((row) => !verified(row,now) && !later.includes(row))
  const target = params.get('video')
  const selected = target ? filtered.find((row) => row.id === target && !active.includes(row)) : null
  return <>
    <PageHeading title="Cultos ao Vivo" />
    {active.length > 0 && <section className="panel stack home-section" aria-label="Transmissão ao vivo">
      <h2>Ao vivo no canal da igreja</h2>
      {active.map((item) => <StreamCard key={item.id} item={item} now={now} />)}
    </section>}
    <div className="toolbar"><label>Pesquisar transmissões<input value={search} type="search" onChange={(event) => setSearch(event.target.value)} /></label>
      <External url={info.rows[0]?.youtube}>Canal oficial da igreja</External>
    </div>
    {!rows.loading && !rows.error && !active.length && <p>Nenhuma transmissão ao vivo confirmada no momento.</p>}
    {selected && <section className="home-section"><StreamCard item={selected} now={now} /></section>}
    {[{title:'Próximas transmissões',items:later},{title:'Histórico',items:older}].filter(({ items }) => items.length).map(({title,items}) =>
      <section className="home-section stack" key={title}><h2>{title}</h2><div className="cards">{items.filter((item) => item.id !== selected?.id).map((item) => <StreamCard key={item.id} item={item} now={now} />)}</div></section>
    )}
    {!filtered.length && <Collection data={{...rows,rows:filtered}} empty="Nenhuma transmissão encontrada.">{null}</Collection>}
  </>
}

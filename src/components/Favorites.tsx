import { createContext, useContext, useState, type ReactNode } from 'react'
import { Heart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useRows, value, type Rows } from '../lib/data'
import { database, errorMessage } from '../lib/supabase'
import { Collection, PageHeading } from './ui'

const kinds = {
  event_id: { relation: 'events', name: 'title', label: 'Evento', path: '/app/agenda/' },
  song_id: { relation: 'worship_songs', name: 'title', label: 'Louvor', path: '/app/louvor?musica=' },
  verse_id: { relation: 'verses', name: 'reference', label: 'Versículo', path: '/app/versiculo?versiculo=' },
  stream_id: { relation: 'streams', name: 'title', label: 'Transmissão', path: '/app/ao-vivo?video=' },
}
type FavoriteKind = keyof typeof kinds
const FavoritesContext = createContext<Rows | null>(null)
const BibleFavoritesContext = createContext<Rows | null>(null)

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const data = useRows(profile?.status === 'approved' ? 'favorites' : '', {
    select: '*,events(title),worship_songs(title),verses(reference),streams(title)',
  })
  const bibleData = useRows(profile?.status === 'approved' ? 'bible_favorites' : '', { select: 'id,edition,book_id,book_name,chapter,verse,body,created_at', order: 'created_at' })
  return <FavoritesContext.Provider value={data}><BibleFavoritesContext.Provider value={bibleData}>{children}</BibleFavoritesContext.Provider></FavoritesContext.Provider>
}

export function FavoriteButton({ kind, id }: { kind: FavoriteKind; id: string }) {
  const data = useContext(FavoritesContext)
  const { profile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  if (!data || profile?.status !== 'approved') return null
  const existing = data.rows.find((item) => item[kind] === id)
  const label = existing ? 'Remover dos favoritos' : 'Adicionar aos favoritos'
  async function toggle() {
    if (busy || !data) return
    setBusy(true)
    setMessage('')
    try {
      const api = database().from('favorites')
      const { error } = await (existing ? api.delete().eq('id', existing.id) : api.insert({ [kind]: id }))
      if (error && error.code !== '23505') throw error
      data.refresh()
    } catch (error) { setMessage(errorMessage(error)) }
    finally { setBusy(false) }
  }
  return <div className="favorite-control">
    <button type="button" className="icon-button" title={label} aria-label={label} aria-pressed={!!existing} disabled={busy || data.loading || !!data.error} onClick={() => void toggle()}>
      <Heart size={20} fill={existing ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
    {message && <small role="alert">{message}</small>}
  </div>
}

export function BibleVerseFavoriteButton({ edition, bookId, bookName, chapter, verse, body }: { edition: string; bookId: string; bookName: string; chapter: number; verse: number; body: string }) {
  const data = useContext(BibleFavoritesContext)
  const { profile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const existing = data?.rows.find((row) => value(row, 'edition') === edition && value(row, 'book_id') === bookId && Number(row.chapter) === chapter && Number(row.verse) === verse)
  const reference = `${bookName} ${chapter}:${verse}`
  const label = existing ? `Remover ${reference} dos favoritos` : `Adicionar ${reference} aos favoritos`
  if (!data || profile?.status !== 'approved') return null
  async function toggle() {
    if (busy || !data) return
    setBusy(true)
    setMessage('')
    try {
      const api = database().from('bible_favorites')
      const { error } = await (existing ? api.delete().eq('id', existing.id) : api.insert({ edition, book_id: bookId, book_name: bookName, chapter, verse, body }))
      if (error && error.code !== '23505') throw error
      data.refresh()
    } catch (error) { setMessage(errorMessage(error)) }
    finally { setBusy(false) }
  }
  return <span className="favorite-control bible-verse-favorite">
    <button type="button" className="icon-button" title={label} aria-label={label} aria-pressed={!!existing} disabled={busy || data.loading || !!data.error} onClick={() => void toggle()}>
      <Heart size={19} fill={existing ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
    {message && <small role="alert">{message}</small>}
  </span>
}

export function Favorites() {
  const data = useContext(FavoritesContext)
  const bibleData = useContext(BibleFavoritesContext)
  const combined: Rows | null = data && bibleData ? {
    rows: [
      ...data.rows.map((row) => ({ ...row, favorite_type: 'content' })),
      ...bibleData.rows.map((row) => ({ ...row, favorite_type: 'bible' })),
    ],
    loading: data.loading || bibleData.loading,
    error: data.error || bibleData.error,
    savedAt: data.savedAt || bibleData.savedAt,
    refresh: () => { data.refresh(); bibleData.refresh() },
  } : null
  return <>
    <PageHeading title="Meus favoritos" />
    {combined && <Collection data={combined} empty="Seus favoritos aparecerão aqui."><div className="stack">
      {combined.rows.map((row) => {
        if (row.favorite_type === 'bible') {
          const edition = value(row, 'edition')
          const bookId = value(row, 'book_id')
          const bookName = value(row, 'book_name')
          const chapter = Number(row.chapter)
          const verse = Number(row.verse)
          return <article key={'bible:' + row.id} className="panel summary-line bible-favorite-row">
            <BibleVerseFavoriteButton edition={edition} bookId={bookId} bookName={bookName} chapter={chapter} verse={verse} body={value(row, 'body')} />
            <div><small>{(edition === 'onbv' ? 'NBV' : 'B\u00edblia Livre') + ' · Vers\u00edculo'}</small><h3>{bookName} {chapter}:{verse}</h3><p>{value(row, 'body')}</p></div>
          </article>
        }
        const kind = (Object.keys(kinds) as FavoriteKind[]).find((key) => row[key])
        if (!kind) return null
        const config = kinds[kind]
        const content = row[config.relation] as Record<string, string> | null
        if (!content) return null
        const id = value(row,kind)
        return <article key={'content:' + row.id} className="panel summary-line">
          <FavoriteButton kind={kind} id={id} />
          <div><small>{config.label}</small><h3><Link to={config.path + id}>{content[config.name]}</Link></h3></div>
        </article>
      })}
    </div></Collection>}
  </>
}

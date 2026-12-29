import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Collection, External, Feedback, Image, PageHeading } from '../components/ui'
import { useRows, value } from '../lib/data'
import { formatDate } from '../lib/format'
import { database, errorMessage } from '../lib/supabase'

const categories = ['Geral','Pastores','Louvor','Departamentos','Ação Social','Eventos']

export function AnnouncementList({ department }: { department?: string }) {
  const { profile,managementMode } = useAuth()
  const member = profile?.status === 'approved'
  const [category,setCategory] = useState('')
  const [search,setSearch] = useState('')
  const [history,setHistory] = useState(false)
  const [limit,setLimit] = useState(24)
  const [busy,setBusy] = useState('')
  const [notice,setNotice] = useState('')
  const data = useRows('announcements',{ order:'published_at', lte:['published_at',new Date().toISOString().slice(0,16) + ':59Z'],limit,
    ...(department ? { eq:['department_id',department] } : category ? { eq:['category',category] } : {}) })
  const reads = useRows(member ? 'announcement_reads' : '', { eq:['user_id',profile?.id ?? ''] })
  const viewed = new Set(reads.rows.map((row) => row.announcement_id))
  const query = search.trim().toLocaleLowerCase('pt-BR')
  const rows = data.rows.filter((row) => {
    const inactive = row.archived || (row.expires_at && new Date(value(row,'expires_at')).getTime() <= Date.now())
    return (history || !inactive) && (!query || [row.title,row.description].some((text) =>
      typeof text === 'string' && text.toLocaleLowerCase('pt-BR').includes(query)))
  }).sort((a,b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
  async function mark(id: string) {
    setBusy(id)
    try {
      const { error } = await database().from('announcement_reads').insert({ announcement_id:id })
      if (error && error.code !== '23505') throw error
      setNotice('Leitura registrada.')
      reads.refresh()
    } catch (error) { setNotice(errorMessage(error)) }
    finally { setBusy('') }
  }
  return <>
    {!department && <div className="toolbar">
      <label>Pesquisar avisos<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <label>Categoria<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Todas</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
      {managementMode && profile?.role === 'admin' && <label className="checkbox"><input type="checkbox" checked={history} onChange={(event) => setHistory(event.target.checked)} /> Incluir arquivados e expirados</label>}
    </div>}
    {notice && <Feedback error={notice !== 'Leitura registrada.'}>{notice}</Feedback>}
    <Collection data={{...data,rows}} empty="Nenhum aviso encontrado."><div className="cards">{rows.map((row) => {
      const isPublic = row.audience ? row.audience === 'public' : row.is_public
      const read = viewed.has(row.id)
      return <article className="panel record-card" key={row.id}>
        <Image url={row.image_url} className="card-image" />
        <p className="category">{value(row,'category')}{row.pinned ? ' · Fixado' : ''}{row.important ? ' · Importante' : ''}{member ? read ? ' · Lido' : ' · Não lido' : ''}</p>
        <h3>{value(row,'title')}</h3><p className="muted">{[formatDate(value(row,'published_at')),value(row,'author_label')].filter(Boolean).join(' · ')}</p>
        <p className="prose-text">{value(row,'description')}</p>
        <div className="button-row">
          <External url={row.attachment_url}>Abrir anexo</External>
          {member && !read && !row.archived && (!row.expires_at || new Date(value(row,'expires_at')).getTime() > Date.now()) && <button className="button secondary" disabled={busy === row.id || reads.loading || !!reads.error} onClick={() => void mark(row.id)}>{row.requires_read ? 'Confirmar leitura' : 'Marcar como lido'}</button>}
        </div>
      </article>
    })}</div></Collection>
    {data.rows.length === limit && limit < 120 && <button className="button secondary" onClick={() => setLimit(limit + 24)}>Carregar mais avisos</button>}
  </>
}

export function Notices() {
  return <><PageHeading title="Mural de Avisos" /><AnnouncementList /></>
}

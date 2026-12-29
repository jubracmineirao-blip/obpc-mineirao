import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Feedback, PageHeading } from '../components/ui'
import { database } from '../lib/supabase'
import { value, type Row } from '../lib/data'

const sections = [
  { table: 'events', field: 'title', label: 'Eventos', href: (row: Row) => '/app/agenda/' + row.id },
  { table: 'departments', field: 'title', label: 'Departamentos', href: (row: Row) => '/app/departamentos/' + row.id },
  { table: 'worship_songs', field: 'title', label: 'Louvores', href: (row: Row) => '/app/louvor?musica=' + row.id, member: true },
  { table: 'verses', field: 'reference', label: 'Versículos', href: (row: Row) => '/app/versiculo?versiculo=' + row.id },
  { table: 'church_settings', field: 'name', label: 'Informações da igreja', href: () => '/app' },
]
type Result = { label: string; items: { id: string; title: string; href: string }[] }

function highlight(title: string, term: string): ReactNode {
  const start = title.toLocaleLowerCase('pt-BR').indexOf(term.toLocaleLowerCase('pt-BR'))
  if (start < 0) return title
  return <>{title.slice(0,start)}<mark>{title.slice(start,start + term.length)}</mark>{title.slice(start + term.length)}</>
}

export function Search() {
  const [params, setParams] = useSearchParams()
  const auth = useAuth()
  const term = (params.get('q') ?? '').slice(0,100)
  const query = term.trim()
  const identity = auth.session?.user.id ?? ''
  const approved = auth.profile?.status === 'approved'
  const [state, setState] = useState<{ key: string; rows: Result[]; errors: number }>()
  const key = JSON.stringify([query,identity,approved])
  useEffect(() => {
    if (query.length < 2) return
    let alive = true
    const timer = window.setTimeout(() => {
      const pattern = '%' + query.replace(/[\\%_]/g, '\\$&') + '%'
      const requests = sections.filter((section) => !section.member || approved).map(async ({table, field, label, href}) => {
        let request = database().from(table).select('id,' + field).ilike(field,pattern).limit(8)
        if (table === 'streams') request = request.eq('visible',true)
        if (table === 'verses') request = request.or('daily_position.not.is.null,verse_date.lte.' + new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()))
        const { data, error } = await request
        if (error) throw error
        return { label, items: ((data ?? []) as unknown as Row[]).map((row) => ({ id: row.id, title: value(row,field), href: href(row) })) }
      })
      void Promise.allSettled(requests).then((results) => {
        if (!alive) return
        setState({ key, rows: results.flatMap((result) => result.status === 'fulfilled' && result.value.items.length ? [result.value] : []),
          errors: results.filter((result) => result.status === 'rejected').length })
      })
    },300)
    return () => { alive = false; window.clearTimeout(timer) }
  },[query,approved,key])
  const result = state?.key === key ? state : null
  return <>
    <PageHeading title="Pesquisar" />
    <label className="form-width">O que você procura?<input type="search" maxLength={100} value={term} onChange={(event) => setParams({ q: event.target.value },{ replace:true })} autoFocus /></label>
    <div className="home-section stack">
      {query.length < 2 ? <div className="button-row">{['Cultos','Louvor','Ação Social'].map((suggestion) => <button key={suggestion} className="button secondary" onClick={() => setParams({q:suggestion})}>{suggestion}</button>)}</div> :
        !result ? <Feedback>Pesquisando…</Feedback> : <>
          {result.errors > 0 && <Feedback error>Algumas categorias estão indisponíveis. Tente novamente em instantes.</Feedback>}
          {!result.rows.length && !result.errors && <Feedback>Nenhum resultado encontrado.</Feedback>}
          {result.rows.map(({label,items}) => <section className="panel stack" key={label}><h2>{label}</h2>
            {items.map((item) => <Link className="text-button" key={item.id} to={item.href}>{highlight(item.title,query)}</Link>)}</section>)}
        </>}
    </div>
  </>
}

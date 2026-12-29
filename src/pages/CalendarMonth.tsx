import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Row } from '../lib/data'
import { value } from '../lib/data'
import { formatDate } from '../lib/format'

const columns = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const dayFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Sao_Paulo' })
export function eventDate(row: Row) {
  if (row.planned_date) return value(row,'planned_date')
  const instant = Date.parse(value(row,'starts_at'))
  return Number.isFinite(instant) ? dayFormatter.format(instant) : ''
}

export function CalendarMonth({ month, day, today, rows, onMonth, onDay, onToday }: {
  month: string; day: string; today: string; rows: Row[]
  onMonth: (change: number) => void; onDay: (day: string) => void; onToday: () => void
}) {
  const start = new Date(month + '-01T12:00:00Z')
  const last = new Date(start)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  const programs = new Map<string, Row[]>()
  for (const row of rows) {
    const date = eventDate(row)
    if (date) programs.set(date,[...(programs.get(date) ?? []),row])
  }
  return <section className="panel month-calendar" aria-label="Calendário mensal">
    <div className="month-switch">
      <button type="button" className="icon-button" onClick={() => onMonth(-1)} aria-label="Mês anterior"><ChevronLeft aria-hidden="true" /></button>
      <strong aria-live="polite">{new Intl.DateTimeFormat('pt-BR', { month:'long', year:'numeric', timeZone:'UTC' }).format(start)}</strong>
      <button type="button" className="icon-button" onClick={() => onMonth(1)} aria-label="Próximo mês"><ChevronRight aria-hidden="true" /></button>
    </div>
    <button type="button" className="button secondary calendar-today" onClick={onToday}>Hoje</button>
    <div className="calendar-grid">{columns.map((label) => <span key={label}>{label}</span>)}
      {Array.from({ length:start.getUTCDay() },(_,index) => <span key={'gap-' + index} aria-hidden="true" />)}
      {Array.from({ length:last.getUTCDate() },(_,index) => {
        const number = index + 1
        const date = month + '-' + String(number).padStart(2,'0')
        const items = programs.get(date) ?? []
        const active = items.filter((row) => !row.cancelled)
        const regular = active.some((row) => row.category === 'Cultos')
        const special = active.some((row) => row.category !== 'Cultos')
        const names = [regular && 'culto', special && 'evento especial', items.some(row => row.cancelled) && 'cancelamento'].filter(Boolean)
        return <button type="button" key={date} aria-pressed={day === date} aria-current={today === date ? 'date' : undefined}
          aria-label={[formatDate(date),items.length ? items.length + (items.length === 1 ? ' programação' : ' programações') : '',...names].filter(Boolean).join(' · ')}
          onClick={() => onDay(date)}>
          {number}<span className="calendar-markers" aria-hidden="true">{regular && <i />}{special && <i className="special" />}{items.some((row) => row.cancelled) && <i className="cancelled" />}</span>
        </button>
      })}
    </div>
    <ul className="calendar-legend"><li><i /> Culto</li><li><i className="special" /> Evento especial</li><li><i className="cancelled" /> Cancelamento</li></ul>
  </section>
}

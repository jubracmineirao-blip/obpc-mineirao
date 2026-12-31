import { value, type Row } from './data'

export const eventCategories = ['Cultos', 'Congressos', 'Campanhas', 'Reuniões', 'Eventos especiais', 'Departamentos', 'Ensaios', 'Ações sociais']

export function shiftDay(date: string, offset: number) {
  const next = new Date(date + 'T12:00:00Z')
  next.setUTCDate(next.getUTCDate() + offset)
  return next.toISOString().slice(0,10)
}

export function recurringServices(times: Row[], from: string, until: string, address = '') {
  const result: Row[] = []
  for (let day = from; day < until; day = shiftDay(day,1)) {
    const weekday = new Date(day + 'T12:00:00Z').getUTCDay()
    for (const service of times) {
      if (service.calendar_enabled === false) continue
      if (Number(service.weekday) !== weekday || !value(service,'service_time')) continue
      result.push({
        id: service.id + '-' + day, title: value(service,'title'), is_public: true,
        starts_at: day + 'T' + value(service,'service_time') + '-03:00', category:'Cultos',
        location: address, recurring: true,
      })
    }
  }
  return result
}

function dateParts(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return { year, month, day }
}

function dayOfWeek(date: string) {
  const { year, month, day } = dateParts(date)
  return new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay()
}

function weekOfMonth(date: string) {
  return Math.ceil(dateParts(date).day / 7)
}

export function agendaRuleOccurrences(rules: Row[], from: string, until: string) {
  const result: Row[] = []
  for (let date = from; date < until; date = shiftDay(date, 1)) {
    for (const rule of rules) {
      if (rule.active === false || !value(rule, 'starts_on') || date < value(rule, 'starts_on')) continue
      if (value(rule, 'end_on') && date > value(rule, 'end_on')) continue
      const start = value(rule, 'starts_on')
      const kind = value(rule, 'recurrence_type')
      let occurs = false
      if (kind === 'monthly_nth_weekday') {
        occurs = dayOfWeek(date) === Number(rule.weekday) && weekOfMonth(date) === Number(rule.week_of_month)
      } else if (kind === 'annual_date') {
        const current = dateParts(date)
        const origin = dateParts(start)
        occurs = current.month === origin.month && current.day === origin.day
      } else if (kind === 'annual_month_weekday') {
        const current = dateParts(date)
        const origin = dateParts(start)
        occurs = current.month === origin.month && dayOfWeek(date) === Number(rule.weekday)
      } else if (kind === 'annual_last_weekday') {
        const current = dateParts(date)
        const origin = dateParts(start)
        const nextOccurrence = new Date(Date.UTC(current.year, current.month - 1, current.day + 7, 12))
        occurs = current.month === origin.month && dayOfWeek(date) === Number(rule.weekday) && nextOccurrence.getUTCMonth() !== current.month - 1
      } else if (kind === 'date_range') {
        occurs = Boolean(value(rule, 'end_on')) && date <= value(rule, 'end_on')
      }
      if (!occurs) continue
      const time = value(rule, 'start_time').slice(0, 5)
      result.push({
        ...rule,
        id: `agenda-rule-${rule.id}-${date}`,
        planned_date: date,
        starts_at: time ? `${date}T${time}:00-03:00` : null,
        recurring: true,
        agenda_rule_id: rule.id,
      })
    }
  }
  return result
}

function programDate(row: Row) {
  const planned = value(row, 'planned_date')
  if (planned) return planned
  const instant = Date.parse(value(row, 'starts_at'))
  return Number.isFinite(instant) ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(instant) : ''
}

export function suppressRegularProgramsOnEventDays(rows: Row[]) {
  const eventDays = new Set(rows
    .filter((row) => !row.cancelled && !row.exception && !row.rehearsal && (!row.recurring || row.agenda_rule_id))
    .map(programDate)
    .filter(Boolean))
  return rows.filter((row) => {
    const isRegular = Boolean(row.rehearsal) || Boolean(row.recurring && !row.agenda_rule_id)
    return !isRegular || !eventDays.has(programDate(row))
  })
}

export function mergePrograms(regular: Row[], published: Row[]) {
  const confirmedTimes = new Set(published.filter((row) => row.category === 'Cultos').map((row) => Date.parse(value(row,'starts_at'))))
  return [...published,...regular.filter((row) => !confirmedTimes.has(Date.parse(value(row,'starts_at'))))]
    .filter((row) => Number.isFinite(Date.parse(value(row,'starts_at'))))
    .sort((a,b) => Date.parse(value(a,'starts_at')) - Date.parse(value(b,'starts_at')))
}

export function upcomingPrograms(rows: Row[], now: number) {
  const instant = (row: Row) => Date.parse(value(row,'starts_at') || (value(row,'planned_date') ? value(row,'planned_date') + 'T12:00:00-03:00' : ''))
  const future = rows.filter((row) => !row.cancelled && instant(row) >= now)
    .sort((a,b) => instant(a) - instant(b))
  return { nextEvent:future[0], nextService:future.find((row) => row.category === 'Cultos') }
}

const calendarText = (text: string) => text.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[;,]/g,'\\$&')
const calendarTime = (date: Date) => date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')

export function downloadEvent(row: Row, reminder = false) {
  const start = new Date(value(row,'starts_at'))
  const lines = [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OBPC Vila Mineirao//Agenda//PT-BR',
    'BEGIN:VEVENT','UID:' + row.id + '@obpc-vila-mineirao','DTSTAMP:' + calendarTime(new Date()),
    'DTSTART:' + calendarTime(start), 'SUMMARY:' + calendarText(value(row,'title')),
    'LOCATION:' + calendarText(value(row,'location')), 'DESCRIPTION:' + calendarText(value(row,'description')),
    ...(reminder ? ['BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Lembrete da agenda','END:VALARM'] : []),
    'END:VEVENT','END:VCALENDAR','',
  ]
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'agenda-obpc.ics'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url),1000)
}

export function applyCalendarExceptions(rows:Row[], exceptions:Row[]){const dayOf=(r:Row)=>value(r,"planned_date")||new Date(value(r,"starts_at")).toLocaleDateString("sv-SE",{timeZone:"America/Sao_Paulo"});const hidden=rows.filter(r=>!exceptions.some(e=>value(e,"exception_date")===dayOf(r)&&(e.occurrence_id==="*"||e.occurrence_id===r.id)));return [...hidden,...exceptions.map(e=>({...e,starts_at:value(e,"exception_date")+"T00:00:00-03:00",planned_date:value(e,"exception_date"),category:"Aviso de programação",cancelled:true,recurring:true,is_public:true,exception:true}))]}

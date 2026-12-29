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

export function mergePrograms(regular: Row[], published: Row[]) {
  const confirmedTimes = new Set(published.filter((row) => row.category === 'Cultos').map((row) => Date.parse(value(row,'starts_at'))))
  return [...published,...regular.filter((row) => !confirmedTimes.has(Date.parse(value(row,'starts_at'))))]
    .filter((row) => Number.isFinite(Date.parse(value(row,'starts_at'))))
    .sort((a,b) => Date.parse(value(a,'starts_at')) - Date.parse(value(b,'starts_at')))
}

export function upcomingPrograms(rows: Row[], now: number) {
  const future = rows.filter((row) => !row.cancelled && Date.parse(value(row,'starts_at')) >= now)
    .sort((a,b) => Date.parse(value(a,'starts_at')) - Date.parse(value(b,'starts_at')))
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

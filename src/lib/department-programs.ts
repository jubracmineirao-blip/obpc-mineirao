import { useAuth } from '../auth/AuthProvider'
import { useRows, value, type Row } from './data'
import { shiftDay } from './events'

export function useDepartmentPrograms(from: string, until: string, events: Row[], department?: string) {
  const auth = useAuth()
  const scope = department ? { eq: ['department_id', department] as [string,string] } : {}
  const programs = useRows('department_programs', scope)
  const rehearsals = useRows(auth.profile?.status === 'approved' ? 'rehearsals' : '', {
    ...scope, order:'starts_at', ascending:true, gte:['starts_at',from+'T00:00:00-03:00'], lte:['starts_at',until+'T02:59:59.999Z'],
  })
  const exceptions = new Set(events.filter(row => row.program_id).map(row => row.program_id + '-' + row.program_date))
  const rows: Row[] = rehearsals.rows.map(row => ({...row,category:'Ensaios',rehearsal:true,is_public:false}))
  for (let day = from; day < until; day = shiftDay(day,1)) {
    const weekday = new Date(day+'T12:00:00Z').getUTCDay()
    for (const program of programs.rows) {
      const normalizedTitle=value(program,'title').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
      const normalizedDescription=value(program,'description').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
      if(normalizedTitle==='intercessao'&&!value(program,'program_time')&&normalizedDescription==='horario a confirmar.')continue
      const id = program.id+'-'+day
      if (program.weekday !== weekday || exceptions.has(id)) continue
      const time = value(program,'program_time')
      rows.push({...program,id,planned_date:day,recurring:true,category:'Departamentos',starts_at:time ? day+'T'+time+'-03:00' : null})
    }
  }
  return {rows,loading:programs.loading || rehearsals.loading,error:programs.error || rehearsals.error,refresh:() => {programs.refresh(); rehearsals.refresh()}}
}

import {applyCalendarExceptions} from './events'
import { useDepartmentPrograms } from './department-programs'
import { useRows, value } from './data'
import { agendaRuleOccurrences, mergePrograms, recurringServices, shiftDay, suppressRegularProgramsOnEventDays, upcomingPrograms } from './events'

export function useUpcoming(today: string, now: number) {
  const exceptions=useRows('calendar_exceptions',{gte:['exception_date',today],lte:['exception_date',shiftDay(today,93)]})
  const services = useRows('service_times', { order:'weekday', ascending:true, cachePublic:true })
  const special = useRows('events', {
    order:'starts_at', ascending:true, limit:250, cachePublic:true,
    gte:['starts_at',today + 'T00:00:00-03:00'],
  })
  const agendaRules = useRows('agenda_recurrences',{cachePublic:true})
  const programs = useDepartmentPrograms(today,shiftDay(today,93),special.rows)
  const rows = suppressRegularProgramsOnEventDays([...mergePrograms(recurringServices(services.rows,today,shiftDay(today,93)),special.rows),...programs.rows,...agendaRuleOccurrences(agendaRules.rows,today,shiftDay(today,93))])
  return { ...upcomingPrograms(applyCalendarExceptions(rows,exceptions.rows),now), loading: services.loading || special.loading || exceptions.loading || programs.loading || agendaRules.loading,
    error:special.error || services.error || exceptions.error || programs.error || agendaRules.error, refresh:() => { special.refresh(); services.refresh(); exceptions.refresh(); programs.refresh(); agendaRules.refresh() } }
}

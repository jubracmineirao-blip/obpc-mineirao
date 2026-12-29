import { useChurchClock } from './church-clock'
import { useRows, value, type Row } from './data'

export const bibleLicense = 'https://ebible.org/porbr2018/copyright.htm'
export const bibleCredit = 'Bíblia Livre · © 2018 Diego Santos, Mario Sérgio e Marco Teles'

export function useDailyVerse() {
  const { today } = useChurchClock()
  return useRows('daily_verse', { eq:['verse_date',today], limit:1, cachePublic:true })
}

export function verseShareText(row: Row) {
  return value(row,'body') + ' — ' + value(row,'reference') + (row.daily_position ? '\n' + bibleCredit + '\n' + bibleLicense : '')
}

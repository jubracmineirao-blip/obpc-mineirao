import { useEffect, useState } from 'react'

const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })

export function useChurchClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const interval = window.setInterval(update, 10000)
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return { now, today: day.format(now) }
}

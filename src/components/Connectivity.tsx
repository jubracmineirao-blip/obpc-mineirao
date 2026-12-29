import { useEffect, useState } from 'react'
import { Feedback } from './ui'

export function Connectivity() {
  const [online, setOnline] = useState(navigator.onLine)
  const [update, setUpdate] = useState<ServiceWorker | null>(null)
  const [updating, setUpdating] = useState(false)
  useEffect(() => {
    const changed = () => setOnline(navigator.onLine)
    window.addEventListener('online',changed)
    window.addEventListener('offline',changed)
    let active = true
    let registration: ServiceWorkerRegistration | undefined
    let installing: ServiceWorker | null = null
    const check = () => {
      if (active && registration?.waiting && navigator.serviceWorker.controller) setUpdate(registration.waiting)
    }
    const found = () => {
      installing?.removeEventListener('statechange',check)
      installing = registration?.installing ?? null
      installing?.addEventListener('statechange',check)
    }
    if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.ready.then((ready) => {
      if (!active) return
      registration = ready
      registration.addEventListener('updatefound',found)
      found()
      check()
    })
    return () => {
      active = false
      window.removeEventListener('online',changed)
      window.removeEventListener('offline',changed)
      registration?.removeEventListener('updatefound',found)
      installing?.removeEventListener('statechange',check)
    }
  },[])
  return <>
    {!online && <Feedback>Sem conexão. Dados públicos salvos podem estar desatualizados. <button className="text-button" onClick={() => location.reload()}>Tentar novamente</button></Feedback>}
    {update && <Feedback>Uma nova versão do aplicativo está disponível. <button className="text-button" disabled={updating} onClick={() => {
      setUpdating(true)
      navigator.serviceWorker.addEventListener('controllerchange',() => location.reload(),{ once:true })
      update.postMessage('obpc-activate-update')
    }}>{updating ? 'Atualizando…' : 'Atualizar agora'}</button></Feedback>}
  </>
}

import { useEffect, useState } from 'react'
import { Image } from './ui'

export function AppSplash() {
  const [finished, setFinished] = useState(false)
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced'
    const timer = window.setTimeout(() => setFinished(true), reduced ? 0 : 6200)
    return () => window.clearTimeout(timer)
  }, [])
  if (finished) return null
  return <div className="app-splash" role="status" aria-label="Inicializando aplicativo">
    <div className="app-splash-stage" aria-hidden="true">
      <span className="app-splash-glow" />
      <span className="app-splash-orbit" />
      <Image url="/icons/acervo/0-0.png" className="welcome-logo" alt="" eager />
      <span className="app-splash-progress" />
    </div>
  </div>
}

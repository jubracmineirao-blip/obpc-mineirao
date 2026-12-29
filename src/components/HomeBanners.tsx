import { Editor } from '../admin/Editor'
import { modules } from '../admin/modules'
import { notifyContentChange } from '../lib/data'
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, MapPin, Pause, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useRows, value } from '../lib/data'
import { usePreferences } from '../lib/preferences'
import { External, Image } from './ui'
import { useAuth } from '../auth/AuthProvider'

export function HomeBanners({ fallback }: { fallback: string }) {
  const auth = useAuth()
  const [editing,setEditing]=useState(false)
  const settings=useRows('church_settings',{limit:1,poll:true})
  const { motion } = usePreferences()
  const banners = useRows('home_banners', { poll:true,eq:['visible',true], order:'position', ascending:true, limit:12 })
  const [position,setPosition] = useState(0)
  const [paused,setPaused] = useState(false)
  const [hovered,setHovered] = useState(false)
  const count = banners.rows.length
  const active = banners.rows[position % (count || 1)]
  const cacheKey='obpc-home-banner-url-v1'
  const cached=useMemo(()=>{try{return localStorage.getItem(cacheKey)||''}catch{return ''}},[])
  const resolved=String(active?.image_url || value(settings.rows[0],'banner_url') || fallback)
  const imageUrl=(banners.loading || settings.loading)?(cached||undefined):resolved
  useEffect(()=>{if(!banners.loading&&!settings.loading&&resolved){try{localStorage.setItem(cacheKey,resolved)}catch{}}},[banners.loading,settings.loading,resolved])

  useEffect(() => {
    if (count < 2 || editing || paused || hovered || motion === 'reduced') return
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const timer = window.setInterval(() => { if (!media.matches) setPosition((index) => index + 1) },8000)
    return () => window.clearInterval(timer)
  },[count,paused,hovered,motion,editing])
  return <>{editing && auth.managementMode && <section className="panel stack"><button className="text-button" onClick={()=>setEditing(false)}>Fechar edição</button><Editor key={active?.id || settings.rows[0]?.id} module={{...modules.find(m=>m.table===(active?"home_banners":"church_settings"))!,fields:[{name:active?"image_url":"banner_url",label:"Fotografia da igreja",type:"image",required:true}]}} row={active || settings.rows[0]} onSaved={()=>{notifyContentChange(active?"home_banners":"church_settings");setEditing(false)}}/></section>}<section className="home-hero" aria-label="Destaques da igreja" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
    <Image url={imageUrl} eager />
    {auth.managementMode && auth.profile?.role === "admin" && <button className="button secondary photo-edit" onClick={()=>setEditing(!editing)}>Editar fotografia</button>}
    <div>
      {active && value(active,"title") && value(active,"title").toLocaleLowerCase("pt-BR") !== "o brasil para cristo" && <h2>{value(active,"title")}</h2>}
      {active && value(active,"description") && <p>{value(active,"description")}</p>}
      {Boolean(active?.destination) && <External url={active.destination}>Saiba mais</External>}
      {
        <a className="button gold" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=R.%20Ermolau%20del%20Cistia%2C%201310%2C%20Vila%20Mineir%C3%A3o%2C%20Sorocaba%20-%20SP">Conheça a igreja <ArrowRight size={17} aria-hidden="true" /></a>}
      {count > 1 && <div className="banner-controls">
        <button type="button" className="icon-button" aria-label="Banner anterior" onClick={() => { setPaused(true); setPosition((index) => (index - 1 + count) % count) }}><ChevronLeft /></button>
        <span>{position % count + 1} / {count}</span>
        <button type="button" className="icon-button" aria-label="Próximo banner" onClick={() => { setPaused(true); setPosition((index) => index + 1) }}><ChevronRight /></button>
        <button type="button" className="icon-button" aria-label={paused ? 'Retomar carrossel' : 'Pausar carrossel'} onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</button>
      </div>}
    </div>
  </section></>
}

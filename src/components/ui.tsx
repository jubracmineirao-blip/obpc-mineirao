import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight, CalendarDays, Check, RefreshCw } from 'lucide-react'
import { safeUrl, spotifyEmbed, youtubeEmbed } from '../lib/format'
import type { Rows } from '../lib/data'
import { database, errorMessage } from '../lib/supabase'
import { galleryImages, publicImageSource } from '../lib/media'

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="page-heading"><h1>{title}</h1>{children && <p>{children}</p>}</header>
}

export function SectionHeading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="section-heading"><h2>{children}</h2>{action}</div>
}

export function Feedback({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={'feedback' + (error ? ' feedback-error' : '')} role={error ? 'alert' : 'status'}>{children}</div>
}

export function Collection({ data, empty, children }: { data: Rows; empty: string; children: ReactNode }) {
  if (data.loading) return <div className="panel skeleton-status" role="status"><span>Carregando…</span><i aria-hidden="true" /><i aria-hidden="true" /></div>
  if (data.error) return <Feedback error>{data.error} <button className="text-button" onClick={data.refresh}><RefreshCw size={15} /> Tentar novamente</button></Feedback>
  return data.rows.length > 0 ? <>{data.savedAt && <Feedback>Informações salvas em {new Date(data.savedAt).toLocaleString('pt-BR')}. Aguarde a conexão para atualizar.</Feedback>}{children}</> : <div className="empty"><CalendarDays size={22} aria-hidden="true" />{empty}</div>
}

export function External({ url, children }: { url: unknown; children: ReactNode }) {
  const href = safeUrl(url)
  return href ? <a className="text-button" href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={15} aria-hidden="true" /></a> : null
}

export function Image({ url, alt = '', className, eager = false }: { url: unknown; alt?: string; className?: string; eager?: boolean }) {
  const src = typeof url === 'string' && (['/icons/official-logo.webp', '/icons/church.webp', '/icons/obpc-oficial.webp', '/icons/512.png'].includes(url) || /^\/icons\/(departamentos|social|acervo)\/[a-z0-9-]+\.(png|jpg|webp)$/.test(url))
    ? url : safeUrl(url) || (typeof url === 'string' ? publicImageSource(url) : undefined)
  return src ? <img src={src} alt={alt} className={className} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" /> : null
}

export function Player({ url, label, spotify = false }: { url: unknown; label: string; spotify?: boolean }) {
  const [open, setOpen] = useState(false)
  const src = spotify ? spotifyEmbed(url) : youtubeEmbed(url)
  const provider = spotify ? 'Spotify' : 'YouTube'
  return <div className="player">
    {src && (open ? <iframe src={src} title={label} className={spotify ? 'spotify' : 'video'} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      : <button className="button secondary" onClick={() => setOpen(true)}>Carregar player do {provider}</button>)}
    <External url={url}>Abrir no {provider}</External>
  </div>
}

export function CopyTextButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState(false)
  async function copy() {
    setMessage('')
    setManual(false)
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        setMessage('Copiado com sucesso.')
        return
      }
    } catch { /* Tenta a c?pia selecion?vel em navegadores sem acesso ? ?rea de transfer?ncia. */ }
    try {
      const field = document.createElement('textarea')
      field.value = text
      field.setAttribute('readonly', '')
      field.style.position = 'fixed'
      field.style.opacity = '0'
      document.body.append(field)
      field.focus()
      field.select()
      field.setSelectionRange(0, field.value.length)
      const copied = document.execCommand('copy')
      field.remove()
      if (copied) { setMessage('Copiado com sucesso.'); return }
    } catch { /* Mostra o texto selecion?vel abaixo. */ }
    setManual(true)
    setMessage('N\xe3o foi poss\xedvel copiar. Selecione o texto abaixo.')
  }
  return <><button type="button" className="button secondary" onClick={() => void copy()}>{label}</button>{message && <span role="status" className="copy-feedback">{message}</span>}{manual && <textarea className="share-fallback" aria-label="Texto para copiar" readOnly value={text} onFocus={(event) => event.currentTarget.select()} />}</>
}
const galleryImageCache = new Map<string, { url: string; expires: number }>()
const galleryCachePrefix = 'obpc-gallery-url-v1:'
function readGalleryImageCache(path: string) {
  const memory = galleryImageCache.get(path)
  if (memory) return memory
  try {
    const raw = localStorage.getItem(galleryCachePrefix + encodeURIComponent(path))
    const cached = raw ? JSON.parse(raw) as { url?: unknown; expires?: unknown } : null
    if (typeof cached?.url === 'string' && typeof cached.expires === 'number') {
      const result = { url: cached.url, expires: cached.expires }
      galleryImageCache.set(path, result)
      return result
    }
  } catch { /* O cache local pode estar indisponível neste navegador. */ }
  return undefined
}
function writeGalleryImageCache(path: string, image: { url: string; expires: number }) {
  galleryImageCache.set(path, image)
  try {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(galleryCachePrefix))
    if (keys.length >= 140) localStorage.removeItem(keys[0])
    localStorage.setItem(galleryCachePrefix + encodeURIComponent(path), JSON.stringify(image))
  } catch { /* O cache local é opcional. */ }
}

export function GalleryImage({ path, alt, className = 'card-image', eager = false }: { path: string; alt: string; className?: string; eager?: boolean }) {
  const [image, setImage] = useState<{ path: string; url: string; error: string } | undefined>(() => {
    const cached = readGalleryImageCache(path)
    return cached && cached.expires > Date.now() ? { path, url: cached.url, error: '' } : undefined
  })
  useEffect(() => {
    let active = true
    const cached = readGalleryImageCache(path)
    if (cached && cached.expires > Date.now()) {
      setImage({ path, url: cached.url, error: '' })
      return () => { active = false }
    }
    setImage((previous) => previous?.path === path ? previous : undefined)
    void database().storage.from(galleryImages).createSignedUrl(path, 3600).then(({ data, error }) => {
      if (active) {
        const url = data?.signedUrl ?? ''
        if (url) writeGalleryImageCache(path, { url, expires: Date.now() + 50 * 60 * 1000 })
        setImage({ path, url, error: error ? errorMessage(error) : '' })
      }
    })
    return () => { active = false }
  }, [path])
  if (!image || image.path !== path) return <span className={className + ' image-placeholder'} aria-hidden="true" />
  if (image.error) return <Feedback error>{image.error}</Feedback>
  return <img src={image.url} alt={alt} className={className} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" />
}

export function GalleryVideo({ path, alt, className = 'video' }: { path: string; alt: string; className?: string }) {
  const [media, setMedia] = useState<{path:string;url:string;error:string}>()
  useEffect(() => {
    let active = true
    const cached = readGalleryImageCache(path)
    if (cached && cached.expires > Date.now()) {
      setMedia({path,url:cached.url,error:''})
      return () => { active = false }
    }
    setMedia((previous) => previous?.path === path ? previous : undefined)
    void database().storage.from(galleryImages).createSignedUrl(path,3600).then(({data,error}) => {
      if (!active) return
      const url = data?.signedUrl ?? ''
      if (url) writeGalleryImageCache(path,{url,expires:Date.now()+50*60*1000})
      setMedia({path,url,error:error?errorMessage(error):''})
    })
    return () => { active = false }
  },[path])
  if (!media || media.path !== path) return <span className={className + ' image-placeholder'} aria-hidden="true" />
  if (media.error) return <Feedback error>{media.error}</Feedback>
  return <video className={className} src={media.url} controls preload="metadata" playsInline aria-label={alt} />
}

import { ArrowUpRight } from 'lucide-react'
import { safeUrl } from '../lib/format'
import type { Row } from '../lib/data'
import { SectionHeading, Image } from './ui'

const networks = [['youtube','YouTube'],['facebook','Facebook'],['instagram','Instagram'],['tiktok','TikTok'],['spotify','Spotify']]

function whatsapp(church?: Row) {
  for (const [field,label] of [['whatsapp','WhatsApp da igreja'],['social_whatsapp','WhatsApp da Ação Social']]) {
    const address = safeUrl(church?.[field])
    if (!address) continue
    const url = new URL(address)
    if (!['wa.me','api.whatsapp.com','www.whatsapp.com','web.whatsapp.com'].includes(url.hostname)) continue
    if (field === 'whatsapp' && ['wa.me','api.whatsapp.com'].includes(url.hostname)) {
      url.searchParams.set('text','Olá! Gostaria de obter informações sobre a OBPC Vila Mineirão.')
    }
    return { url:url.href,label }
  }
  return null
}

function SocialButton({ icon, label, url, image }: { icon:string; label:string; url:string; image?:unknown }) {
  return <a href={url} className="social-link" target="_blank" rel="noopener noreferrer">
    <Image url={image || "/icons/social/" + icon + ".png"} alt={label} />
    <strong>{label}</strong><ArrowUpRight size={17} aria-hidden="true" />
  </a>
}

export function WhatsAppLink({ church }: { church?: Row }) {
  const contact = whatsapp(church)
  return contact ? <SocialButton icon="whatsapp" image={church?.whatsapp_image_url} {...contact} /> : null
}

export function SocialLinks({ church }: { church?: Row }) {
  if (!whatsapp(church) && !networks.some(([key]) => safeUrl(church?.[key]))) return null
  return <section className="panel home-section">
    <SectionHeading>Redes sociais e contato</SectionHeading>
    <div className="social-links">{networks.map(([id,label]) => {
      const url = safeUrl(church?.[id])
      return url ? <SocialButton key={id} icon={id} image={church?.[id+"_image_url"]} url={url} label={label} /> : null
    })}<WhatsAppLink church={church} /></div>
  </section>
}

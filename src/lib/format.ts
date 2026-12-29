export const churchDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())

export function formatDate(value: string, withTime = false) {
  if (!value) return ''
  const date = new Date(value.length === 10 ? value + 'T12:00:00-03:00' : value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', dateStyle: 'long', ...(withTime && { timeStyle: 'short' }),
  }).format(date)
}

export function churchInputTime(value: string) {
  if (!value) return ''
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(value)).replace(' ', 'T')
}

export function safeUrl(value: unknown) {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined
  } catch {
    return undefined
  }
}

export function youtubeEmbed(value: unknown) {
  const url = safeUrl(value)
  if (!url) return undefined
  const parsed = new URL(url)
  const parts = parsed.pathname.split('/').filter(Boolean)
  const id = parsed.hostname === 'youtu.be' ? parts[0] :
    ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(parsed.hostname)
      ? parsed.searchParams.get('v') ?? (['live', 'shorts', 'embed'].includes(parts[0]) ? parts[1] : undefined)
      : undefined
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? 'https://www.youtube-nocookie.com/embed/' + id : undefined
}

export function spotifyEmbed(value: unknown) {
  const resource = spotifyContentUrl(value)
  return resource ? `https://open.spotify.com/embed/${resource.type}/${resource.id}` : undefined
}

export function spotifyContentUrl(value: unknown, allowedTypes: Array<'track' | 'playlist' | 'album'> = ['track','playlist','album']) {
  const url = safeUrl(value)
  if (!url) return undefined
  const parsed = new URL(url)
  if (parsed.hostname !== 'open.spotify.com') return undefined
  const parts = parsed.pathname.split('/').filter(Boolean)
  if (/^intl-[a-z]{2}(?:-[a-z]{2})?$/i.test(parts[0] ?? '')) parts.shift()
  const type = parts[0] as 'track' | 'playlist' | 'album' | undefined
  const id = parts[1]
  return parts.length === 2 && !!type && allowedTypes.includes(type) && /^[A-Za-z0-9]{22}$/.test(id ?? '')
    ? { type, id, url: `https://open.spotify.com/${type}/${id}` } : undefined
}

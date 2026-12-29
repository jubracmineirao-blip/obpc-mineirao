export function youtubePlaylistUrl(input: unknown) {
  if (typeof input !== 'string') return undefined
  try {
    const url = new URL(input.trim())
    const list = url.searchParams.get('list') ?? ''
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        !['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname) ||
        !['/playlist','/watch'].includes(url.pathname) || !/^[A-Za-z0-9_-]{10,150}$/.test(list)) return undefined
    return 'https://www.youtube.com/playlist?list=' + list
  } catch { return undefined }
}

export function youtubeVideoThumbnail(input: unknown) {
  if (typeof input !== 'string') return undefined
  try {
    const url = new URL(input)
    if (url.protocol !== 'https:') return undefined
    const video = url.hostname === 'youtu.be' ? url.pathname.slice(1) :
      ['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)
        ? url.searchParams.get('v') ?? url.pathname.split('/')[2] ?? ''
        : ''
    if (/^[A-Za-z0-9_-]{11}$/.test(video)) return 'https://i.ytimg.com/vi/' + video + '/hqdefault.jpg'
  } catch { return undefined }
}

export function youtubeVideoUrl(input:unknown){
 if(typeof input!=='string')return undefined
 try{const url=new URL(input.trim());if(url.protocol!=='https:'||url.port||url.username||url.password)return undefined
 const id=url.hostname==='youtu.be'?url.pathname.slice(1):['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)?(url.pathname==='/watch'?url.searchParams.get('v'): /^\/(shorts|live|embed)\//.test(url.pathname)?url.pathname.split('/')[2]:null):null
 return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:undefined
 }catch{return undefined}
}

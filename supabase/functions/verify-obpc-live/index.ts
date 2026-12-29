import { createClient } from 'npm:@supabase/supabase-js@2.95.3'
import { confirmedLive, type YoutubeVideo } from './validation.ts'

function videoId(value: string) {
  const url = new URL(value)
  const parts = url.pathname.split('/').filter(Boolean)
  const id = url.hostname === 'youtu.be' ? parts[0] :
    ['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)
      ? url.searchParams.get('v') ?? (['live','embed'].includes(parts[0]) ? parts[1] : undefined) : undefined
  return id && /^[\w-]{11}$/.test(id) ? id : undefined
}

Deno.serve(async (request) => {
  const token = Deno.env.get('OBPC_LIVE_SYNC_SECRET')
  if (!token || request.method !== 'POST' || request.headers.get('Authorization') !== 'Bearer ' + token) return new Response('Unauthorized', {status:401})
  const key = Deno.env.get('OBPC_YOUTUBE_API_KEY')
  const channel = Deno.env.get('OBPC_YOUTUBE_CHANNEL_ID')
  const url = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!key || !channel || !url || !service) return new Response('Integration unavailable', {status:503})
  const db = createClient(url,service,{ auth:{persistSession:false} })
  const discovery: string[] = []
  let discoveryFailed=false
  const {data:claimed,error:claimError}=await db.rpc('claim_live_discovery',{target_channel:channel})
  if(claimError)return new Response('Discovery unavailable',{status:503})
  if(claimed){
    const search=new URLSearchParams({key,part:'snippet',channelId:channel,eventType:'live',type:'video',maxResults:'5'})
    const result=await fetch('https://www.googleapis.com/youtube/v3/search?'+search,{signal:AbortSignal.timeout(8000)}).catch(()=>null)
    if(!result?.ok)discoveryFailed=true
    if(result?.ok){
      const body=await result.json() as {items?:{id?:{videoId?:string}}[]}
      for(const item of body.items??[]){const id=item.id?.videoId;if(id&&/^[\w-]{11}$/.test(id))discovery.push(id)}
    }
  }
  const {data,error} = await db.from('streams').select('id,youtube_url,visible').order('starts_at',{ascending:false,nullsFirst:false}).limit(250)
  if (error) return new Response('Database unavailable',{status:503})
  const candidates: {row:string|null;id:string}[] = (data ?? []).filter(row=>row.visible).slice(0,40).flatMap((row) => {
    try { const id = videoId(row.youtube_url); return id ? [{row:row.id,id}] : [] } catch { return [] }
  })
  for(const id of discovery)if(!(data??[]).some(row=>{try{return videoId(row.youtube_url)===id}catch{return false}}))candidates.push({row:null,id})
  if (!candidates.length) return Response.json({checked:0,discoveryFailed},{status:discoveryFailed?503:200})
  const params = new URLSearchParams({ key,part:'snippet,liveStreamingDetails',id:[...new Set(candidates.map((item) => item.id))].join(',') })
  const response = await fetch('https://www.googleapis.com/youtube/v3/videos?' + params,{signal:AbortSignal.timeout(8000)}).catch(() => null)
  if (!response?.ok) return new Response('YouTube unavailable',{status:503})
  const feed = await response.json() as { items?: YoutubeVideo[] }
  const active = new Set((feed.items ?? []).filter(item => confirmedLive(item,channel)).map(item => item.id))
  for(const item of feed.items??[]){
    if(!active.has(item.id)||candidates.some(c=>c.id===item.id&&c.row))continue
    const {error}=await db.from('streams').insert({title:(item.snippet?.title||'Transmissão da igreja').slice(0,100),youtube_url:'https://www.youtube.com/watch?v='+item.id,starts_at:item.liveStreamingDetails!.actualStartTime,visible:true,live_verified_at:new Date().toISOString()})
    if(error)return new Response('Could not register live stream',{status:503})
  }
  const liveRows = candidates.filter((item) => item.row && active.has(item.id)).map((item) => item.row!)
  const otherRows = candidates.filter((item) => item.row && !active.has(item.id)).map((item) => item.row!)
  const updates = []
  if (liveRows.length) updates.push(db.from('streams').update({live_verified_at:new Date().toISOString()}).in('id',liveRows))
  if (otherRows.length) updates.push(db.from('streams').update({live_verified_at:null}).in('id',otherRows))
  if ((await Promise.all(updates)).some((result) => result.error)) return new Response('Database unavailable',{status:503})
  return Response.json({checked:candidates.length,discoveryFailed},{status:discoveryFailed?503:200})
})

import { createClient } from 'npm:@supabase/supabase-js@2.95.3'
import webPush from 'npm:web-push@3.6.7'

type Delivery = { notification_id: string; subscription_id: string; endpoint: string; p256dh: string; auth_key: string }
type Notice = { id: string; title: string; description: string; related_path: string | null }
const providers = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/

Deno.serve(async (request) => {
  const secret = Deno.env.get('OBPC_PUSH_DISPATCH_SECRET')
  if (request.method !== 'POST' || !secret || request.headers.get('Authorization') !== 'Bearer ' + secret) return new Response('Unauthorized', { status: 401 })
  const url = Deno.env.get('SUPABASE_URL')
  const databaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const subject = Deno.env.get('OBPC_VAPID_SUBJECT')
  const publicKey = Deno.env.get('OBPC_VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('OBPC_VAPID_PRIVATE_KEY')
  if (!url || !databaseKey || !subject || !publicKey || !privateKey) return new Response('Push environment is incomplete', { status: 503 })
  const client = createClient(url, databaseKey, { auth: { persistSession: false } })
  const { data, error } = await client.rpc('claim_obpc_pushes')
  if (error) return new Response('Delivery queue unavailable', { status: 503 })
  const deliveries = (data ?? []) as Delivery[]
  if (!deliveries.length) return Response.json({ claimed: 0, sent: 0 })
  const ids = [...new Set(deliveries.map((delivery) => delivery.notification_id))]
  const { data: notices, error: noticesError } = await client.from('notifications').select('id,title,description,related_path').in('id', ids)
  if (noticesError) return new Response('Notification content unavailable', { status: 503 })
  const byId = new Map(((notices ?? []) as Notice[]).map((notice) => [notice.id, notice]))
  let sent = 0
  for (let index = 0; index < deliveries.length; index += 8) {
    await Promise.all(deliveries.slice(index, index + 8).map(async (delivery) => {
      const endpoint = new URL(delivery.endpoint)
      if (endpoint.protocol !== 'https:' || !providers.test(endpoint.hostname) || endpoint.port || endpoint.username || endpoint.password) return
      try {
        const notice = byId.get(delivery.notification_id)
        const payload = notice ? JSON.stringify({ title: notice.title, body: notice.description, url: notice.related_path ?? '/app/notificacoes', tag: 'obpc-' + delivery.notification_id }) : '{}'
        await webPush.sendNotification({ endpoint: delivery.endpoint, keys: { p256dh: delivery.p256dh, auth: delivery.auth_key } },
          payload, { TTL: 1800, timeout: 5000, vapidDetails: { subject, publicKey, privateKey } })
        const result = await client.rpc('finish_obpc_push', { notification: delivery.notification_id, subscription: delivery.subscription_id })
        if (!result.error) sent += 1
      } catch (failure) {
        const status = (failure as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) await client.from('push_subscriptions').delete().eq('id', delivery.subscription_id)
      }
    }))
  }
  return Response.json({ claimed: deliveries.length, sent })
})
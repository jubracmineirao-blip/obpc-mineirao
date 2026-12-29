import { database, errorMessage } from './supabase'

const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
export const pushAvailable = () => Boolean(vapidKey && 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator && window.isSecureContext)

export async function enablePush() {
  if (!pushAvailable() || !vapidKey) throw new Error('Notificações indisponíveis neste dispositivo.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Permissão de notificações não concedida.')
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration?.active) throw new Error('Reabra o aplicativo antes de ativar as notificações.')
  const rawKey = atob(vapidKey.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(vapidKey.length / 4) * 4, '='))
  const existing = await registration.pushManager.getSubscription()
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: Uint8Array.from(rawKey, (character) => character.charCodeAt(0)),
  })
  const data = subscription.toJSON()
  const { error } = await database().from('push_subscriptions').upsert({
    endpoint: data.endpoint, p256dh: data.keys?.p256dh, auth_key: data.keys?.auth,
  }, { onConflict: 'user_id,endpoint' })
  if (error) {
    if (!existing) await subscription.unsubscribe().catch(() => false)
    throw new Error(errorMessage(error))
  }
}

export async function disablePush() {
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  const { error } = await database().from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
  if (error) throw new Error(errorMessage(error))
  await subscription.unsubscribe()
}

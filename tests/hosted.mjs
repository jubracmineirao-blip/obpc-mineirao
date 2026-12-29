import assert from 'node:assert/strict'
const base = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!base || !key) throw new Error('Configure as duas variáveis públicas do Supabase para o teste hospedado.')
const headers = { apikey: key }

async function list(path) {
  const response = await fetch(base + '/rest/v1/' + path, { headers })
  assert.equal(response.ok, true, path + ' HTTP ' + response.status)
  return response.json()
}
const [church, services, departments, donations, daily, pix] = await Promise.all([
  list('church_settings?select=id,name,address'), list('service_times?select=title,weekday,service_time'),
  list('departments?select=title,leader_label'), list('donation_options?select=destination'),
  list('daily_verse?select=id,reference,verse_date'), list('institutional_pix?select=id'),
])
assert.equal(church.length, 1)
assert.match(church[0].address, /Sorocaba/)
assert.ok(services.length > 0)
assert.ok(departments.some((row) => row.title === 'Louvor'))
assert.ok(departments.some((row) => row.title === 'Intercessão' && row.leader_label === 'Elisangela Pedroso'))
assert.equal(daily.length,1)
assert.ok(daily[0].reference)
assert.equal(pix.length,1)
assert.equal((await list('daily_verse?select=id,reference,verse_date'))[0].id,daily[0].id)
assert.deepEqual(donations.map((row) => row.destination).sort(), ['Ação Social', 'Ofertas da igreja'])
console.log('Conteúdo institucional disponível pela API para visitantes.')
await Promise.all([
  list('home_banners?select=id,title'), list('streams?select=id,live_verified_at'),
  list('announcements?select=id,archived,pinned,audience'), list('events?select=id,cancelled,series_id'),
  list('gallery?select=id,events(title),gallery_photos(count),preview:gallery_photos(id,image_url,storage_path)&preview.order=created_at.asc&preview.limit=1'),
])

for (const resource of ['profiles', 'department_members', 'prayer_requests', 'schedules', 'push_subscriptions', 'favorites', 'event_attendance', 'department_requests', 'community_requests', 'admin_audit', 'announcement_reads', 'notification_preferences', 'worship_playlists', 'worship_playlist_songs']) {
  const response = await fetch(base + '/rest/v1/' + resource + '?select=*', { headers })
  assert.ok([401, 403].includes(response.status), resource + ' HTTP ' + response.status)
}
const forbidden = await fetch(base + '/rest/v1/church_settings?id=eq.' + encodeURIComponent(church[0].id), {
  method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: church[0].name }),
})
assert.ok([401, 403].includes(forbidden.status), 'alteração sem conta HTTP ' + forbidden.status)
console.log('Consultas privadas e edição institucional recusadas para visitantes.')

const auth = await fetch(base + '/auth/v1/token?grant_type=password', {
  method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email:'conta-inexistente@example.test', password:'senha-exclusiva-da-verificacao' }),
})
assert.ok([400, 401].includes(auth.status), 'login inválido HTTP ' + auth.status)
const failure = await auth.json()
assert.equal(failure.error_code, 'invalid_credentials')
console.log('O Auth hospedado recusou as credenciais inválidas.')

const push = await fetch(base + '/functions/v1/dispatch-obpc-push', { method: 'POST' })
assert.equal(push.status, 401)
console.log('O serviço de push recusou um despacho sem autorização.')

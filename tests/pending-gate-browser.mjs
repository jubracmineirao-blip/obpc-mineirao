import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const project = 'https://zzcrjqaufyqarsxmlkuw.supabase.co'
const origin = 'http://127.0.0.1:5173'
const id = 'd0a8a9d8-a2b8-4ff5-8c08-9c22b596b101'
const expires = Math.floor(Date.now() / 1000) + 3600
const user = { id, aud: 'authenticated', role: 'authenticated', email: null, is_anonymous: true, app_metadata: {}, user_metadata: {} }
const token = [JSON.stringify({ alg: 'HS256', typ: 'JWT' }), JSON.stringify({ sub: id, exp: expires, role: 'authenticated', is_anonymous: true }), 'isolated']
  .map((part) => Buffer.from(part).toString('base64url')).join('.')
const browser = await chromium.launch({ channel: 'msedge', headless: true })

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await context.addInitScript(([key, session]) => localStorage.setItem(key, JSON.stringify(session)), [
    'sb-zzcrjqaufyqarsxmlkuw-auth-token',
    { access_token: token, refresh_token: 'isolated', expires_at: expires, user },
  ])
  await context.route((url) => url.origin === project, async (route) => {
    const path = new URL(route.request().url()).pathname
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const json = path === '/auth/v1/user' ? user : path === '/rest/v1/profiles'
      ? [{ id, full_name: 'Solicitante de teste', role: 'member', status: 'pending' }] : []
    return route.fulfill({ headers, json })
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(origin + '/app')
  await page.getByRole('heading', { name: 'Aguardando aprovação' }).waitFor()
  assert.equal(await page.getByRole('link', { name: 'Departamentos' }).count(), 0)
  await page.getByRole('link', { name: 'Já tenho uma conta de gestão' }).click()
  await page.getByRole('heading', { name: 'Conta antiga / gestão' }).waitFor()
  assert.equal(await page.locator('input[name=email]').count(), 1)
  assert.equal(await page.locator('input[name=password]').count(), 1)
  assert.deepEqual(errors, [])
  console.log('Cadastro pendente: app bloqueado e conta de gestão acessível (390px)')
  await context.close()
} finally {
  await browser.close()
}

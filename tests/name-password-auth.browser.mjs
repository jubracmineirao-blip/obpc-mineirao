import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const base = 'http://127.0.0.1:5173'
const name = `Teste E2E OBPC ${Date.now()}`
const passwords = ['MembroE2E-First-2026!', 'MembroE2E-Second-2026!']
const createdIds = []

async function register(fullName, password, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  await page.goto(`${base}/cadastro`, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Nome completo', { exact: true }).fill(fullName)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Solicitar acesso' }).click()
  try { await page.getByRole('heading', { name: 'Aguardando aprovação' }).waitFor() }
  catch (error) { console.error('register failure', page.url(), await page.locator('body').innerText()); throw error }
  const session = await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const value = JSON.parse(localStorage.getItem(key) || '{}')
        if (value?.user?.id) return { id: value.user.id, isAnonymous: value.user.is_anonymous }
      }
    }
    return null
  })
  assert.ok(session?.id, 'signup returns a persistent Supabase session')
  assert.equal(session.isAnonymous, false, 'member account is not anonymous')
  await context.close()
  return session.id
}

async function login(fullName, password, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  await page.goto(`${base}/entrar`, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Nome completo', { exact: true }).fill(fullName)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByRole('heading', { name: 'Aguardando aprovação' }).waitFor()
  await context.close()
}

async function rejectDuplicate(fullName, password) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  await page.goto(`${base}/cadastro`, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Nome completo', { exact: true }).fill(fullName)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Solicitar acesso' }).click()
  await page.getByText('Não foi possível concluir. Verifique os dados e tente novamente.').waitFor()
  assert.equal(new URL(page.url()).pathname, '/cadastro')
  await context.close()
}

try {
  createdIds.push(await register(name, passwords[0], 390))
  await rejectDuplicate(name, passwords[0])
  createdIds.push(await register(name, passwords[1], 1280))
  await login(name, passwords[0], 390)
  await login(name, passwords[1], 1280)
  console.log(JSON.stringify({ result: 'passed', name, createdIds }))
} finally {
  await browser.close()
}

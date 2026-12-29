import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' })
page.setDefaultTimeout(30000)
try {
  await page.goto('http://127.0.0.1:5173/entrar', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Nome completo', { exact: true }).fill('Teste E2E OBPC 1798515245769')
  await page.getByLabel('Senha', { exact: true }).fill('MembroE2E-First-2026!')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL('**/app')
  await page.getByRole('link', { name: 'Início', exact: true }).first().waitFor()
  assert.equal(await page.getByRole('heading', { name: 'Aguardando aprovação' }).count(), 0)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('link', { name: 'Início', exact: true }).first().waitFor()
  console.log('Login com nome e senha após aprovação: aprovado e sessão preservada após atualizar a página.')
} finally {
  await browser.close()
}

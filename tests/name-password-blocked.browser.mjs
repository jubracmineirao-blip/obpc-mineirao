import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' })
page.setDefaultTimeout(30000)
try {
  await page.goto('http://127.0.0.1:5173/entrar', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Nome completo', { exact: true }).fill('Teste E2E OBPC 1798515245769')
  await page.getByLabel('Senha', { exact: true }).fill('MembroE2E-First-2026!')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByText('Não foi possível concluir. Verifique os dados e tente novamente.').waitFor()
  assert.equal(new URL(page.url()).pathname, '/entrar')
  console.log('Conta suspensa: o login não libera a área do aplicativo.')
} finally {
  await browser.close()
}

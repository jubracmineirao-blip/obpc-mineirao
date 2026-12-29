import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4179, strictPort: true } })
const origin = 'http://127.0.0.1:4179'
let browser
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(30000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(origin + '/app/cultos-e-agenda')
    await page.getByRole('heading', { name: 'Cultos e Agenda', exact: true }).waitFor()
    await page.getByText('Hor\u00e1rios dos cultos', { exact: true }).waitFor()
    await page.getByText('Ter\u00e7a', { exact: true }).waitFor()
    await page.getByText('Quinta', { exact: true }).waitFor()
    await page.getByText('Domingo', { exact: true }).waitFor()
    assert.equal(await page.getByText('20:00', { exact: true }).count(), 2)
    assert.equal(await page.getByText('19:00', { exact: true }).count(), 1)
    await page.goto(origin + '/app')
    await page.getByRole('heading', { name: 'Fotos da igreja', exact: true }).waitFor()
    await page.waitForFunction(() => document.querySelectorAll('.home-photo-card').length === 2)
    await page.waitForFunction(() => [...document.querySelectorAll('.home-photo-card img')].length === 2 && [...document.querySelectorAll('.home-photo-card img')].every(image => image.complete && image.naturalWidth > 0))
    await page.goto(origin + '/app/departamentos')
    await page.waitForFunction(() => [...document.querySelectorAll('img.department-logo')].length >= 10 && [...document.querySelectorAll('img.department-logo')].every(image => image.complete && image.naturalWidth > 0))
    assert.deepEqual(errors, [])
    await context.close()
    console.log('Cultos/Agenda, galeria do In\u00edcio e logos sem falhas em ' + width + ' px')
  }
} finally {
  await browser?.close()
  await new Promise(done => { server.httpServer.close(done); server.httpServer.closeAllConnections() })
}

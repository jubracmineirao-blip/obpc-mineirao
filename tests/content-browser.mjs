import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4177, strictPort: true } })
const origin = 'http://127.0.0.1:4177'
let browser

try {
  browser = await chromium.launch(process.env.OBPC_CHROMIUM_PATH
    ? { executablePath: process.env.OBPC_CHROMIUM_PATH, headless: true }
    : { channel: 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)

  await page.goto(origin + '/app/agenda')
  await page.getByRole('region',{ name:'Calendário mensal' }).getByRole('button',{ name:/· culto/ }).first().click()
  const exportButton = page.getByRole('button', { name: 'Adicionar ao calendário' }).first()
  await exportButton.waitFor()
  const [file] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  assert.equal(file.suggestedFilename(), 'agenda-obpc.ics')
  const contents = []
  for await (const chunk of await file.createReadStream()) contents.push(chunk)
  const calendar = Buffer.concat(contents).toString('utf8')
  assert.match(calendar, /BEGIN:VEVENT/)
  assert.match(calendar, /DTSTART:\d{8}T\d{6}Z/)
  assert.match(calendar, /BEGIN:VALARM\r\nTRIGGER:-PT30M/)

  // Conteúdo de interface criado apenas nas respostas isoladas deste browser.
  const album = '653df1e6-d849-4b75-a27e-c9f2c7717529'
  const fixtures = new Map([
    ['institutional_pix', [{id:'pix-ui',recipient:'Igreja de teste',pix_key:'valor-exclusivo-do-teste-de-interface'}]],
    ['gallery', [{id:album,title:'Álbum de verificação',description:'Fluxo de interface',is_public:true}]],
    ['gallery_photos', [
      {id:'foto-a',gallery_id:album,image_url:'/icons/church.webp',caption:'Primeira imagem'},
      {id:'foto-b',gallery_id:album,image_url:'/icons/obpc-oficial.webp',caption:'Segunda imagem'},
    ]],
  ])
  await page.route(/\/rest\/v1\/(institutional_pix|gallery|gallery_photos)(?:\?|$)/, async (route) => {
    const table = new URL(route.request().url()).pathname.split('/').pop()
    await route.fulfill({
      json: fixtures.get(table),
      headers: {'access-control-allow-origin':'*'},
    })
  })

  await page.goto(origin + '/app/contribuicoes')
  await page.getByRole('button',{name:'Copiar chave Pix'}).click()
  await page.getByText('Chave PIX copiada com sucesso!').waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()),fixtures.get('institutional_pix')[0].pix_key)

  await page.goto(origin + '/app/galeria/' + album)
  await page.getByRole('button',{name:'Ampliar foto 1'}).click()
  const dialog = page.getByRole('dialog',{name:'Visualizar foto'})
  await dialog.getByText('1 de 2').waitFor()
  await dialog.getByRole('button',{name:'Aumentar zoom'}).click()
  assert.match(await dialog.locator('.photo-frame').getAttribute('style'),/scale\(1.25\)/)
  await page.keyboard.press('ArrowRight')
  await dialog.getByText('2 de 2').waitFor()
  await dialog.getByRole('img',{name:'Segunda imagem'}).evaluate((image) => image.decode())
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  const errors = []
  page.on('pageerror',(error) => errors.push(error.message))
  await page.route(/\/rest\/v1\/social_actions(?:\?|$)/,async (route) => {
    await new Promise((resolve) => setTimeout(resolve,250))
    await route.fulfill({json:[],headers:{'access-control-allow-origin':'*'}})
  })
  await page.goto(origin + '/app/acao-social')
  await page.getByRole('heading',{name:'Ação Social — Transformando Vidas'}).waitFor()
  await page.getByText('As ações registradas aparecerão aqui.').waitFor()
  assert.deepEqual(errors,[])
  await page.goto(origin + '/app')
  const daily = page.locator('.verse blockquote')
  await daily.waitFor()
  const verse = await daily.textContent()
  await page.reload()
  await daily.waitFor()
  assert.equal(await daily.textContent(),verse)
  await page.goto(origin + '/app/versiculo')
  await daily.waitFor()
  assert.equal(await daily.textContent(),verse)

  await page.clock.setFixedTime(new Date('2028-02-29T14:00:00Z'))
  await page.goto(origin + '/app/agenda')
  const calendarMonth = page.getByRole('region',{name:'Calendário mensal'})
  await calendarMonth.getByText('fevereiro de 2028').waitFor()
  assert.match(await calendarMonth.locator('[aria-current="date"]').getAttribute('aria-label'),/29/)
  await calendarMonth.getByRole('button',{name:'Próximo mês'}).click()
  await calendarMonth.getByText('março de 2028').waitFor()
  await calendarMonth.getByRole('button',{name:'Hoje',exact:true}).click()
  await calendarMonth.getByText('fevereiro de 2028').waitFor()
  await page.clock.setFixedTime(new Date('2028-03-01T03:00:01Z'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await calendarMonth.getByText('março de 2028').waitFor()
  assert.match(await calendarMonth.locator('[aria-current="date"]').getAttribute('aria-label'),/1 de março/)
  await context.close()
  console.log('Exportação ICS, feedback e cópia de Pix, zoom e navegação da galeria verificados.')
} finally {
  await browser?.close()
  await new Promise((done) => { server.httpServer.close(done); server.httpServer.closeAllConnections() })
}

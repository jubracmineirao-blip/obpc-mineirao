import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({preview:{host:'127.0.0.1',port:4176,strictPort:true}})
const origin = 'http://127.0.0.1:4176'
let browser

function ratio(a,b) {
  const luminance = (color) => color.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number).map((channel) => {
    const value = channel / 255
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  }).reduce((sum,value,index) => sum + value * [.2126,.7152,.0722][index],0)
  const values = [luminance(a),luminance(b)].sort((first,second) => first-second)
  return (values[1]+.05)/(values[0]+.05)
}

try {
  browser = await chromium.launch(process.env.OBPC_CHROMIUM_PATH ?
    {executablePath:process.env.OBPC_CHROMIUM_PATH,headless:true} : {channel:'msedge',headless:true})
  for (const viewport of [{width:1365,height:900},{width:768,height:1024},{width:390,height:844},{width:320,height:720}]) {
    const context = await browser.newContext({viewport,colorScheme:'light'})
    const page = await context.newPage()
    const failures = []
    page.on('pageerror',(error) => failures.push(error.message))
    const root = page.locator('html')
    const theme = async () => root.getAttribute('data-theme')
    const screenFits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= viewport.width)
    const checkContrast = async () => {
      const [text,background] = await page.locator('.welcome').evaluate((element) => [
        getComputedStyle(element.querySelector('h1')).color,getComputedStyle(element).backgroundColor,
      ])
      assert.ok(ratio(text,background) >= 4.5)
    }

    await page.goto(origin)
    await page.getByRole('heading',{level:1,name:'Boas-vindas à nossa igreja!'}).waitFor()
    const logo = page.getByRole('img',{name:'Logo oficial da OBPC Vila Mineirão'})
    assert.equal(await logo.count(),1)
    await logo.evaluate((image) => image.decode())
    assert.equal(await theme(),'light')
    await screenFits()
    await checkContrast()
    await page.emulateMedia({colorScheme:'dark'})
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await checkContrast()
    const worker = await page.evaluate(async () => {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_,reject) => setTimeout(() => reject(new Error('Service worker indisponível')),10000)),
      ])
      const manifest = await (await fetch('/manifest.webmanifest')).json()
      const icons = await Promise.all(manifest.icons.map(async ({src}) => (await fetch(src)).headers.get('content-type')))
      return Boolean(registration.active) && icons.every((type) => type === 'image/png')
    })
    assert.equal(worker,true)
    await page.getByRole('link',{name:'Sou visitante'}).click()
    await page.getByRole('heading',{level:1,name:'Boas-vindas à nossa igreja!'}).waitFor()

    async function openMenu(name) {
      if (viewport.width < 790) {
        await page.getByRole('button',{name:'Abrir menu',exact:true}).click()
        await page.getByRole('dialog',{name:'Menu'}).getByRole('link',{name,exact:true}).click()
      } else await page.getByRole('navigation',{name:'Menu principal'}).getByRole('link',{name,exact:true}).click()
    }
    await openMenu('Configurações')
    const system = page.getByRole('radio',{name:'Sistema (automático)'})
    assert.equal(await system.isChecked(),true)
    await page.getByRole('radio',{name:'Claro',exact:true}).check()
    assert.equal(await theme(),'light')
    await page.reload()
    assert.equal(await page.getByRole('radio',{name:'Claro',exact:true}).isChecked(),true)
    await page.getByRole('radio',{name:'Escuro',exact:true}).check()
    assert.equal(await theme(),'dark')
    await page.emulateMedia({colorScheme:'light'})
    assert.equal(await theme(),'dark')
    const font = page.getByLabel('Tamanho do texto',{exact:true})
    await font.selectOption('large')
    assert.equal(await root.evaluate((node) => getComputedStyle(node).fontSize),'18.4px')
    await font.selectOption('extra')
    const large = await root.evaluate((node) => parseFloat(getComputedStyle(node).fontSize))
    assert.ok(Math.abs(large - 20.8) < .05)
    await page.getByRole('checkbox',{name:'Reduzir animações'}).check()
    await page.reload()
    assert.equal(await root.getAttribute('data-motion'),'reduced')
    assert.equal(await root.getAttribute('data-font'),'extra')
    await screenFits()
    await root.evaluate((node) => { node.style.fontSize = '200%' })
    await screenFits()
    await root.evaluate((node) => node.style.removeProperty('font-size'))
    await font.selectOption('standard')

    await openMenu('Início')
    await page.getByRole('heading',{level:1,name:'Boas-vindas à nossa igreja!'}).waitFor()
    await page.goto(origin + '/app/igreja')
    await page.waitForURL(origin + '/app')
    await page.goto(origin + '/app/agenda')
     await page.getByRole('region',{name:'Calendário mensal'}).waitFor()
    await page.getByRole('button',{name:'Próximo mês'}).click()
    await page.getByRole('button',{name:'Mês anterior'}).click()
    await page.getByRole('button',{name:'Hoje',exact:true}).click()
    assert.equal(await page.locator('[aria-current="date"][aria-pressed="true"]').count(),1)
    await screenFits()
    await page.goto(origin + '/app/pesquisa')
    await page.getByRole('searchbox').fill('Louvor')
    if (process.env.VITE_SUPABASE_URL) await page.getByRole('link',{name:'Louvor',exact:true}).waitFor()
    await page.goto(origin + '/app/favoritos')
    await page.getByRole('heading',{name:'Área do integrante'}).waitFor()
    await page.getByRole('link',{name:'Criar cadastro'}).click()
    assert.equal(await page.getByLabel('Nome completo').getAttribute('required'),'')
    assert.equal(await page.getByLabel('Confirmar senha').getAttribute('required'),'')
    assert.equal(await page.getByLabel('Telefone ou WhatsApp').getAttribute('required'),'')
    await page.getByLabel('Gênero (opcional)').selectOption('undisclosed')
    await page.goto(origin + '/recuperar')
    await page.getByRole('heading',{name:'Recuperar senha'}).waitFor()
    await context.setOffline(true)
    await page.goto(origin + '/app')
    await page.getByRole('heading',{level:1,name:'Boas-vindas à nossa igreja!'}).waitFor()
    await page.goto(origin + '/')
    await page.getByRole('heading',{name:'Sem conexão'}).waitFor()
    assert.equal(await theme(),'dark')
    assert.deepEqual(failures,[])
    await context.close()
    console.log('Temas, acesso público, acessibilidade, agenda e PWA em ' + viewport.width + ' × ' + viewport.height)
  }
} finally {
  await browser?.close()
  await new Promise((done) => { server.httpServer.close(done); server.httpServer.closeAllConnections() })
}



import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{for(const width of [390,1280]){
 const ctx=await browser.newContext({viewport:{width,height:900},permissions:['clipboard-read','clipboard-write'],serviceWorkers:'block'}),p=await ctx.newPage();p.setDefaultTimeout(45000)
 await p.goto('http://127.0.0.1:5173/',{waitUntil:'domcontentloaded'})
 await p.getByRole('status',{name:'Inicializando aplicativo'}).waitFor({state:'hidden'})
 await p.getByRole('img',{name:'Logo oficial da OBPC Vila Mineirão'}).waitFor()
 await p.screenshot({path:'tests/artifacts/atual-entrada-'+width+'.png',fullPage:true})
 await p.getByRole('link',{name:'Sou visitante'}).click()
 await p.getByRole('heading',{name:'Pastores',exact:true}).waitFor()
 await p.waitForFunction(()=>!document.body.innerText.includes('Carregando'))
 await p.locator('.pastors-photo').scrollIntoViewIfNeeded()
 await p.waitForFunction(()=>{const img=document.querySelector('.pastors-photo');return img?.complete&&img.naturalWidth>0})
 assert.ok((await p.getByRole('link',{name:'Conheça a igreja'}).getAttribute('href')).includes('google.com/maps/dir/'))
 await p.screenshot({path:'tests/artifacts/atual-inicio-'+width+'.png',fullPage:true})
 await p.goto('http://127.0.0.1:5173/app/contribuicoes',{waitUntil:'domcontentloaded'})
 await p.getByRole('button',{name:'CONTRIBUIR',exact:true}).click()
 await p.getByRole('button',{name:'OFERTA',exact:true}).click()
 await p.getByRole('button',{name:'Copiar chave PIX',exact:true}).click()
 assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),'obpcmineirao23@gmail.com')
 await p.getByLabel('Valor em reais').fill('20,50')
 await p.getByRole('button',{name:'Gerar PIX com este valor'}).click()
 await p.getByRole('img',{name:'QR Code PIX com o valor escolhido'}).waitFor()
 const panel=await p.locator('.pix-panel').boundingBox(),button=await p.getByRole('button',{name:'Copiar chave PIX',exact:true}).boundingBox(),qr=await p.getByRole('img',{name:'QR Code PIX com o valor escolhido'}).boundingBox()
 const center=b=>b.x+b.width/2
 assert.ok(Math.abs(center(panel)-center(button))<2);assert.ok(Math.abs(center(panel)-center(qr))<2)
 assert.equal(await p.locator('.pix-key').evaluate(el=>getComputedStyle(el).textAlign),'center')
 await p.screenshot({path:'tests/artifacts/atual-pix-'+width+'.png',fullPage:true})
 await ctx.close();console.log('Logo, foto conjunta, Maps e PIX centralizado: '+width+'px OK')
}}finally{await browser.close()}


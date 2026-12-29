import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844}})
 const page=await ctx.newPage();page.setDefaultTimeout(45000)
 await page.goto('http://127.0.0.1:4173/app/versiculo',{waitUntil:'domcontentloaded'})
 await page.getByLabel('Livro',{exact:true}).waitFor()
 await page.evaluate(()=>navigator.serviceWorker.ready)
 await page.reload({waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
 await ctx.setOffline(true)
 await page.goto('http://127.0.0.1:4173/app/versiculo',{waitUntil:'domcontentloaded'})
 await page.getByLabel('Livro',{exact:true}).waitFor()
 assert.equal(await page.getByLabel('Livro',{exact:true}).locator('option').count(),66)
 await page.getByLabel('Livro',{exact:true}).selectOption('65')
 await page.getByRole('heading',{name:'Apocalipse 1',exact:true}).waitFor()
 await page.getByLabel('Versão bíblica',{exact:true}).selectOption('onbv')
 await page.getByLabel('Livro',{exact:true}).waitFor()
 assert.equal(await page.getByLabel('Livro',{exact:true}).locator('option').count(),66)
 await page.getByRole('heading',{name:'Apocalipse 1',exact:true}).waitFor()
 console.log('Build de produção: instalação PWA e Bíblia offline OK.')
 await ctx.close()
}finally{await browser.close()}


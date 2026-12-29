import {chromium} from 'playwright-core'
import jsQR from 'jsqr'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{const p=await browser.newPage();await p.goto('http://127.0.0.1:5173/app/contribuicoes');await p.getByRole('button',{name:'CONTRIBUIR',exact:true}).click()
for(const destination of ['OFERTA','AÇÃO SOCIAL']){
 await p.getByRole('button',{name:destination,exact:true}).click()
 await p.locator('.pix-qr').first().waitFor()
 await p.waitForFunction(()=>{let img=document.querySelector('.pix-qr');return img?.complete&&img.naturalWidth>0})
 const key=(await p.locator('.pix-key').innerText()).trim()
 const raw=await p.locator('.pix-qr').first().evaluate(async img=>{const r=await fetch(img.src);if(!r.ok)throw Error('QR indisponível');const bitmap=await createImageBitmap(await r.blob());const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const context=canvas.getContext('2d');context.drawImage(bitmap,0,0);const data=context.getImageData(0,0,canvas.width,canvas.height);return {width:canvas.width,height:canvas.height,data:Array.from(data.data)}})
 const decoded=jsQR(new Uint8ClampedArray(raw.data),raw.width,raw.height)
 assert.ok(decoded,destination+': QR não decodificado')
 assert.ok(decoded.data.includes(key),destination+': QR diverge da chave cadastrada')
 console.log(destination+': QR cadastrado lido e corresponde à chave. Nenhum pagamento realizado.')
}}finally{await browser.close()}

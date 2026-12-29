import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'msedge',headless:true}),base=new URL(process.env.VITE_SUPABASE_URL),origin='http://127.0.0.1:5173'
try{
 const c=await browser.newContext({serviceWorkers:'block',colorScheme:'dark',viewport:{width:390,height:850}})
 await c.addInitScript(()=>{window.__logos=[];new MutationObserver(()=>{const img=document.querySelector('.home-hero>img');if(img?.src&&!window.__logos.includes(img.src))window.__logos.push(img.src)}).observe(document,{childList:true,subtree:true,attributes:true})})
 await c.route(u=>u.origin===base.origin&&u.pathname.includes('/church_settings'),async r=>{await new Promise(resolve=>setTimeout(resolve,700));await r.continue()})
 const p=await c.newPage();p.setDefaultTimeout(25000)
 for(let i=0;i<2;i++){await p.goto(origin+'/app');await p.locator('.home-hero>img').waitFor();const urls=await p.evaluate(()=>window.__logos);assert.equal(urls.length,1);assert.ok(urls[0].includes('/storage/v1/object/public/church-images/'));assert.equal(await p.locator('.app-splash img[src*="/icons/acervo/0-0.png"]').count(),0)}
 await p.screenshot({path:'tests/artifacts/revisao-inicio-390.png',fullPage:true});await c.close();console.log('Logo: primeiro acesso e recarga com conexão atrasada sem imagem antiga OK')
 const uid='e6bd78d7-2ded-4aa8-8b3c-025bc2f8c8c8',exp=Math.floor(Date.now()/1000)+3600,user={id:uid,role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{}}
 let notices=[{id:'notice',title:'Publicação inicial',description:'Conteúdo compartilhado',related_path:'/app/conteudos/worship_videos/video'}]
 const contexts=[]
 for(let i=0;i<2;i++){
  const ctx=await browser.newContext({serviceWorkers:'block'})
  const token=['{"alg":"HS256","typ":"JWT"}',JSON.stringify({sub:uid,exp}),'isolated'].map(v=>Buffer.from(v).toString('base64url')).join('.')
  await ctx.addInitScript(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),['sb-'+base.hostname.split('.')[0]+'-auth-token',{access_token:token,refresh_token:'isolated',expires_at:exp,user}])
  await ctx.route(u=>u.origin===base.origin,r=>{const t=new URL(r.request().url()).pathname.split('/').at(-1),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});return r.fulfill({headers,json:t==='user'?user:t==='profiles'?[{id:uid,full_name:'Perfil isolado',role:'member',status:'approved'}]:t==='notifications'?notices:[]})})
  const page=await ctx.newPage();page.setDefaultTimeout(35000);await page.goto(origin+'/app/notificacoes');await page.getByRole('heading',{name:'Publicação inicial'}).waitFor();contexts.push({ctx,page})
 }
 notices[0].title='Publicação editada'
 for(const {page} of contexts)await page.getByRole('heading',{name:'Publicação editada'}).waitFor()
 notices=[]
 for(const {page} of contexts)await page.getByText('Nenhuma publicação nova no momento.').waitFor()
 for(const {ctx}of contexts)await ctx.close()
 console.log('Notificações: edição e exclusão sincronizadas automaticamente em duas sessões isoladas OK')
}finally{await browser.close()}

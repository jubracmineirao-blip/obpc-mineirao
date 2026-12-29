import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const project=new URL(process.env.VITE_SUPABASE_URL)
const browser=await chromium.launch({channel:'msedge',headless:true})
const dept='da051eef-673d-4b1e-839d-2d1a752f8fc8',uid='3c0fb972-8a8c-4b91-8e64-98004ebcb130'
try{
for(const width of [390,1280]){
for(const mode of ['member','vice','authorized-vice','leader','admin']){
const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'})
const exp=Math.floor(Date.now()/1000)+3600
const token=['{"alg":"HS256","typ":"JWT"}',JSON.stringify({sub:uid,exp}),'isolated'].map(x=>Buffer.from(x).toString('base64url')).join('.')
await context.addInitScript(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),['sb-'+project.host.split('.')[0]+'-auth-token',{access_token:token,refresh_token:'isolated',expires_at:exp,token_type:'bearer',user:{id:uid,role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{}}}])
await context.route(url=>url.origin===project.origin,async route=>{
const request=route.request(),path=new URL(request.url()).pathname.split('/').at(-1)
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}
if(request.method()==='OPTIONS')return route.fulfill({status:204,headers})
const data={
profiles:[{id:uid,full_name:'Perfil isolado',role:mode==='admin'?'admin':'member',status:'approved',onboarding_completed_at:'2026-01-01'}],
department_members:[{department_id:dept,role:mode==='authorized-vice'?'vice':mode,can_delete:mode==='authorized-vice'}],
departments:[{id:dept,title:'Louvor',is_worship:true,current_playlist_id:'playlist'}],
worship_playlists:[{id:'playlist',department_id:dept,title:'Playlist isolada',youtube_url:'https://www.youtube.com/playlist?list=PLIsolated123456',state:'published'}],
church_settings:[],
}
return route.fulfill({headers,json:data[path]??[]})
})
// Do not play or retrieve recordings: the test checks controls only.
await context.route(/youtube(?:-nocookie)?\.com|ytimg\.com/,route=>route.abort())
const page=await context.newPage(),errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.goto('http://127.0.0.1:5173/app/louvor')
const region=page.getByRole('region',{name:'Estamos ensaiando'})
await region.getByRole('heading',{name:'Playlist isolada'}).waitFor()
if(mode!=='member'){
 if(mode==='admin'){
 if(width<791)await page.getByRole('button',{name:'Abrir menu'}).click()
 await page.locator('.mode-switch').filter({visible:true}).click()
 }
 await page.getByRole('button',{name:'Publicar playlist',exact:true}).waitFor()
 await region.getByRole('button',{name:'Editar publicações'}).waitFor()
}
assert.equal(await region.getByRole('button',{name:'Excluir playlist',exact:true}).count(),['leader','admin','authorized-vice'].includes(mode)?1:0)
assert.equal(await page.getByRole('button',{name:'Publicar playlist',exact:true}).count(),mode==='member'?0:1)
assert.deepEqual(errors,[])
await context.close()
console.log('OK '+mode+' '+width+'px')
}}
}finally{await browser.close()}

import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const base=new URL(process.env.VITE_SUPABASE_URL)
const browser=await chromium.launch({channel:'msedge',headless:true})
const userId='3c0fb972-8a8c-4b91-8e64-98004ebcb130'
try{for(const width of [390,1280]){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:true})
 const exp=Math.floor(Date.now()/1000)+3600
 const token=['{"alg":"HS256","typ":"JWT"}',JSON.stringify({sub:userId,exp}),'isolated-ui-fixture'].map(s=>Buffer.from(s).toString('base64url')).join('.')
 const user={id:userId,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}
 await ctx.addInitScript(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),['sb-'+base.hostname.split('.')[0]+'-auth-token',{access_token:token,refresh_token:'isolated',expires_at:exp,user}])
 let failUpload=true,uploaded=0;const patches=[],albums=[],photos=[]
 const department={id:'7d1a0884-30cf-4c15-86f0-9cba1487b77f',title:'Ação Social',is_social:true}
 await ctx.route(url=>url.origin===base.origin,async route=>{
 const request=route.request(),url=new URL(request.url()),path=url.pathname.split('/').at(-1)
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'}
 if(request.method()==='OPTIONS')return route.fulfill({status:204,headers})
 if(url.pathname.startsWith('/storage/v1/object/')){
  if(failUpload){failUpload=false;return route.fulfill({status:503,headers,json:{message:'Falha temporária no teste'}})}
  uploaded++;return route.fulfill({headers,json:{Key:url.pathname}})
 }
 const profile={id:userId,full_name:'Administrador de teste',role:'admin',status:'approved',birth_date:'1990-01-01',onboarding_completed_at:'2026-01-01'}
 const rows={profiles:[profile],department_members:[],departments:[department],church_settings:[{id:'church'}],gallery:albums,gallery_photos:photos,social_actions:[]}
 if(path==='user')return route.fulfill({headers,json:user})
 if(request.method()==='PATCH'){patches.push({table:path,data:request.postDataJSON()});return route.fulfill({headers,json:{id:'church',...request.postDataJSON()}})}
 if(request.method()==='POST'&&path==='gallery'){const row={id:crypto.randomUUID(),...request.postDataJSON()};albums.push(row);return route.fulfill({headers,json:row})}
 if(request.method()==='POST'&&path==='gallery_photos'){photos.push(request.postDataJSON());return route.fulfill({headers,status:201,json:{}})}
 if(request.method()==='POST'&&path==='prayer_requests')return route.fulfill({headers,status:201,json:{}})
 if(request.method()==='POST'&&path==='social_actions')return route.fulfill({headers,status:201,json:{}})
 if(path==='church_settings'&&request.headers().accept?.includes('vnd.pgrst.object'))return route.fulfill({headers,json:{id:'church'}})
 return route.fulfill({headers,json:rows[path]??(path==='secretary_metrics'?{}:[])})
 })
 const p=await ctx.newPage();p.setDefaultTimeout(30000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:5173/app/painel/importacao')
 await p.getByRole('heading',{name:'Importar conteúdos oficiais'}).waitFor()
 const boxes=p.locator('main input[type="checkbox"]');await boxes.first().waitFor()
 for(let i=1;i<await boxes.count();i++)await boxes.nth(i).uncheck()
 await p.getByRole('button',{name:'Importar conteúdos selecionados'}).click()
 await p.getByText(/Importação interrompida/).waitFor()
 await p.getByRole('button',{name:'Importar conteúdos selecionados'}).click()
 await p.getByRole('button',{name:'Importação concluída',exact:true}).waitFor()
 assert.equal(patches.length,1);assert.equal(patches[0].table,'church_settings')
 assert.equal(Object.keys(patches[0].data).length,4)
 assert.ok(patches[0].data.pastors_image_url.includes('/storage/v1/object/public/church-images/importacao/'))
 assert.ok(uploaded>=3)
 await p.screenshot({path:'tests/artifacts/importacao-'+width+'.png',fullPage:true})
 await p.goto('http://127.0.0.1:5173/cadastro');await p.waitForURL('**/app')
 await p.goto('http://127.0.0.1:5173/app/oracao')
 await p.getByLabel('Pedido de oração',{exact:true}).fill('Pedido sintético de teste, sem dados pessoais.')
 await p.getByRole('button',{name:'Enviar pedido'}).click()
 await p.getByText('Pedido enviado. Somente os responsáveis autorizados poderão acessá-lo.').waitFor()
 assert.deepEqual(errors,[])
 await ctx.close();console.log('Importação com retomada, sessão e pedido privado: '+width+'px OK (API isolada)')
}}finally{await browser.close()}


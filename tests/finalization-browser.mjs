import assert from 'node:assert/strict'
import fs from 'node:fs'
import {chromium} from 'playwright-core'
const origin='http://127.0.0.1:5173',base=new URL(process.env.VITE_SUPABASE_URL)
const browser=await chromium.launch({channel:'msedge',headless:true})
const uid='e6bd78d7-2ded-4aa8-8b3c-025bc2f8c520',dept='9f6d9383-fb76-4a65-8799-217396161ac4'
try{for(const width of [390,768,1280]){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']})
 const p=await ctx.newPage();p.setDefaultTimeout(45000);const issues=[];p.on('pageerror',e=>issues.push(e.message))
 await p.goto(origin+'/app/versiculo')
 await p.getByLabel('Livro',{exact:true}).waitFor()
 await p.getByLabel('Pesquisar livro, referência ou texto').fill('Joã')
 await p.getByRole('button',{name:'João',exact:true}).click()
 await p.getByLabel('Capítulo',{exact:true}).selectOption('3')
 await p.getByLabel('Versículo',{exact:true}).selectOption('16')
 const original=await p.locator('#bible-verse-16').innerText()
 await p.getByLabel('Versão bíblica',{exact:true}).selectOption('onbv')
 await p.getByLabel('Livro',{exact:true}).waitFor()
 await p.getByLabel('Capítulo',{exact:true}).selectOption('3')
 await p.getByLabel('Versículo',{exact:true}).selectOption('16')
 assert.notEqual(await p.locator('#bible-verse-16').innerText(),original)
 assert.ok((await p.locator('#bible-verse-16').innerText()).includes('Filho único'))
 for(const theme of ['light','dark']){await p.evaluate(v=>window.obpcPreferences.set('theme',v),theme);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await p.screenshot({path:'tests/artifacts/final-biblia-'+theme+'-'+width+'.png'})}
 await p.goto(origin+'/app/configuracoes')
 assert.equal(await p.getByRole('link',{name:'Recuperação de conta'}).count(),0)
 await p.getByLabel('Sua sugestão',{exact:true}).fill('Sugestão de teste sem enviar mensagem')
 await p.evaluate(()=>{window.open=url=>{window.__suggestion=url;return null}})
 await p.getByRole('button',{name:'ENVIAR',exact:true}).click()
 const suggestion=await p.evaluate(()=>window.__suggestion)
 assert.equal(new URL(suggestion).pathname,'/5515991852582');assert.equal(new URL(suggestion).searchParams.get('text'),'Sugestão de teste sem enviar mensagem')
 await p.goto(origin+'/app/contribuicoes')
 await p.getByRole('button',{name:'CONTRIBUIR',exact:true}).click()
 const donate=new URL(await p.getByRole('link',{name:'DOAÇÃO',exact:true}).getAttribute('href'))
 assert.equal(donate.pathname,'/5515991852582');assert.equal(donate.searchParams.get('text'),'Olá, paz do senhor eu gostaria de fazer uma doação.')
 await p.getByRole('button',{name:'OFERTA',exact:true}).click()
 await p.getByRole('button',{name:'Copiar chave PIX',exact:true}).click()
 await p.evaluate(()=>{const input=document.createElement('textarea');input.id='clipboard-proof';input.setAttribute('aria-label','Conferência de cópia');document.body.append(input);input.focus()})
 await p.locator('#clipboard-proof').press('Control+V')
 assert.equal(await p.locator('#clipboard-proof').inputValue(),'obpcmineirao23@gmail.com')
 await p.getByRole('button',{name:'AÇÃO SOCIAL',exact:true}).click()
 const socialResponse=await fetch(base.origin+'/rest/v1/donation_options?select=pix_key&destination=eq.'+encodeURIComponent('Ação Social'),{headers:{apikey:process.env.VITE_SUPABASE_PUBLISHABLE_KEY}});assert.equal(socialResponse.ok,true);const socialConfig=(await socialResponse.json())[0];
 if(socialConfig?.pix_key){await p.waitForFunction(key=>document.querySelector('.pix-key')?.textContent===key,socialConfig.pix_key);await p.getByRole('button',{name:'Copiar chave PIX',exact:true}).click();assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),socialConfig.pix_key)}else{await p.getByText('O PIX da Ação Social ainda não foi configurado pela gestão.').waitFor();assert.equal(await p.locator('.pix-key').innerText(),'')}
 assert.deepEqual(issues,[])
 await ctx.close();console.log('Versão bíblica, pesquisa guiada, WhatsApp e PIX independentes: '+width+'px OK')

 for(const role of ['admin','member']){
  const c=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'})
  const exp=Math.floor(Date.now()/1000)+3600,user={id:uid,role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{}}
  const token=['{"alg":"HS256","typ":"JWT"}',JSON.stringify({sub:uid,exp}),'isolated'].map(v=>Buffer.from(v).toString('base64url')).join('.')
  await c.addInitScript(([key,val])=>localStorage.setItem(key,JSON.stringify(val)),['sb-'+base.hostname.split('.')[0]+'-auth-token',{access_token:token,refresh_token:'isolated',expires_at:exp,user}])
  const day=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})
  const church=[{id:crypto.randomUUID(),address:'Endereço de teste isolado',banner_url:'/icons/church.webp'}]
  const exceptions=[],events=[{id:crypto.randomUUID(),title:'Reunião sintética',category:'Reuniões',starts_at:day+'T19:00:00-03:00',is_public:true}]
  const rows={church_settings:church,calendar_exceptions:exceptions,events,departments:[{id:dept,title:'Louvor',is_worship:true}],profiles:[{id:uid,full_name:'Pessoa de teste isolado',role,status:'approved',phone:'15999999999',birth_date:'1990-01-01',onboarding_completed_at:'2026-01-01'}],department_members:[],service_times:[],home_banners:[]}
  await c.route(url=>url.origin===base.origin,async route=>{
   const req=route.request(),url=new URL(req.url()),table=url.pathname.split('/').at(-1),method=req.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS'}
   if(method==='OPTIONS')return route.fulfill({status:204,headers})
   if(url.pathname.startsWith('/storage/v1/object/public/'))return route.fulfill({headers,contentType:'image/png',body:fs.readFileSync('public/icons/social/instagram.png')})
   if(url.pathname.startsWith('/storage/v1/object/')&&method==='POST')return route.fulfill({headers,json:{Key:url.pathname}})
   if(table==='user')return route.fulfill({headers,json:user})
   if(rows[table]&&method==='POST'){const data=req.postDataJSON(),r={id:crypto.randomUUID(),...(Array.isArray(data)?data[0]:data)};rows[table].push(r);return route.fulfill({headers,json:[r]})}
   if(rows[table]&&method==='PATCH'){const row=rows[table].find(r=>r.id===url.searchParams.get('id')?.replace('eq.',''));Object.assign(row,req.postDataJSON());return route.fulfill({headers,json:row})}
   if(rows[table]&&method==='DELETE'){const i=rows[table].findIndex(r=>r.id===url.searchParams.get('id')?.replace('eq.','')),row=rows[table].splice(i,1)[0];return route.fulfill({headers,json:row})}
   return route.fulfill({headers,json:rows[table]??[]})
  })
  const page=await c.newPage();page.setDefaultTimeout(30000);page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message))
  async function mode(){if(width<791)await page.getByRole('button',{name:'Abrir menu',exact:true}).click();await page.locator('.mode-switch:visible').click()}
  await page.goto(origin+'/app')
  await page.getByRole('heading',{name:'Reunião sintética',exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Editar fotografia',exact:true}).count(),0)
  if(role==='admin'){
   await mode()
   await page.getByRole('button',{name:'Editar fotografia',exact:true}).click()
   await page.locator('input[type=file]').setInputFiles('public/icons/social/instagram.png')
   await page.getByRole('button',{name:'Salvar registro',exact:true}).click()
   await page.waitForFunction(()=>document.querySelector('.home-hero>img')?.src.includes('/storage/v1/object/public/'))
   assert.match(church[0].banner_url,/^obpc-media\//)
   await page.getByRole('button',{name:'Cancelar programação / publicar aviso',exact:true}).click()
   await page.getByLabel('Título',{exact:true}).fill('Aviso sintético de cancelamento')
   await page.getByRole('button',{name:'Salvar registro',exact:true}).click()
   await page.getByRole('heading',{name:'Aviso sintético de cancelamento',exact:true}).waitFor()
   assert.equal(await page.getByRole('heading',{name:'Reunião sintética',exact:true}).count(),0)
   assert.equal(events.length,1);assert.equal(exceptions.length,1)
   await page.getByRole('button',{name:'Editar aviso',exact:true}).click()
   await page.getByLabel('Título',{exact:true}).fill('Aviso sintético editado')
   await page.getByRole('button',{name:'Salvar registro',exact:true}).click()
   await page.getByRole('heading',{name:'Aviso sintético editado',exact:true}).waitFor()
   await page.getByRole('button',{name:'Restaurar programação',exact:true}).click()
   await page.getByRole('heading',{name:'Reunião sintética',exact:true}).waitFor()
   assert.equal(exceptions.length,0);assert.equal(events.length,1)
   await mode()
   assert.equal(await page.getByRole('button',{name:'Editar fotografia',exact:true}).count(),0)
   assert.equal(await page.getByRole('button',{name:'Cancelar programação / publicar aviso',exact:true}).count(),0)
  }else{
   assert.equal(await page.locator('.mode-switch').count(),0)
   await page.goto(origin+'/app/painel')
   await page.getByText('Seu cadastro não possui permissão para acessar o painel.').waitFor()
  }
  await page.goto(origin+'/app/louvor')
  await page.getByRole('button',{name:'ENSAIOS',exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Publicar playlist',exact:true}).count(),0)
  await page.screenshot({path:'tests/artifacts/final-ensaios-'+role+'-'+width+'.png',fullPage:true})
  assert.deepEqual(errors,[])
  await c.close();console.log('Modo, fotografia e exceções '+role+' '+width+'px OK (API isolada)')
 }
}}finally{await browser.close()}

import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const origin='http://127.0.0.1:5173',base=new URL(process.env.VITE_SUPABASE_URL)
const browser=await chromium.launch({channel:'msedge',headless:true})
const uid='e6bd78d7-2ded-4aa8-8b3c-025bc2f8c520',dept='9f6d9383-fb76-4a65-8799-217396161ac4',note='0e24bad2-c865-4de9-9fca-8ce66c9f2754'
try{
 for(const width of [390,1280]){
  // Navegação pública real e fonte bíblica local, sem simular conteúdo da igreja.
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'})
  const p=await ctx.newPage();p.setDefaultTimeout(45000)
  const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(origin+'/app/versiculo',{waitUntil:'domcontentloaded'})
  await p.getByLabel('Livro',{exact:true}).waitFor()
  assert.equal(await p.getByLabel('Livro',{exact:true}).locator('option').count(),66)
  await p.getByLabel('Pesquisar livro, referência ou texto').fill('João 3:16')
  await p.getByRole('button',{name:'Pesquisar',exact:true}).click()
  await p.getByRole('heading',{name:'João 3',exact:true}).waitFor()
  assert.ok((await p.locator('#bible-verse-16').innerText()).includes('unigênito'))
  await p.getByRole('button',{name:'Próximo capítulo',exact:true}).click()
  await p.getByRole('heading',{name:'João 4',exact:true}).waitFor()
  await p.getByLabel('Pesquisar livro, referência ou texto').fill('corações')
  await p.getByRole('button',{name:'Pesquisar',exact:true}).click()
  assert.ok(await p.locator('.bible-result').count()>0)
  for(const theme of ['light','dark']){
   await p.evaluate(theme=>window.obpcPreferences.set('theme',theme),theme)
   await p.getByRole('button',{name:'Voltar à leitura',exact:true}).click().catch(()=>{})
   assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),theme)
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
   await p.screenshot({path:'tests/artifacts/biblia-'+theme+'-'+width+'.png',fullPage:false})
  }
  await p.goto(origin+'/app/departamentos',{waitUntil:'domcontentloaded'})
  await p.locator('.logo-tile').first().waitFor()
  assert.equal(await p.locator('.logo-tile').count(),10)
  assert.equal(await p.locator('.logo-tile h3').count(),0)
  const size=await p.locator('.logo-tile').first().boundingBox()
  await p.goto(origin+'/app/redes-sociais',{waitUntil:'domcontentloaded'})
  await p.locator('.social-link').first().waitFor()
  const social=await p.locator('.social-link').first().boundingBox()
  assert.equal(social.width,72);assert.equal(social.height,72)
  assert.equal(await p.locator('.social-link').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)')
  await p.goto(origin+'/app/acao-social',{waitUntil:'domcontentloaded'})
  await p.getByRole('button',{name:'2026',exact:true}).waitFor()
  assert.equal(await p.locator('.history-month').count(),0)
  await p.getByRole('button',{name:'2026',exact:true}).click()
  assert.equal(await p.locator('.history-month').count(),12)
  assert.equal(await p.locator('nav a[href="/app/oracao"]').count(),0)
  assert.deepEqual(errors,[])
  await ctx.close()
  console.log('Bíblia, logos, redes, temas e histórico reais: '+width+'px OK')

  for(const role of ['admin','leader','member']){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'})
   const exp=Math.floor(Date.now()/1000)+3600
   const token=['{"alg":"HS256","typ":"JWT"}',JSON.stringify({sub:uid,exp}),'isolated-test'].map(s=>Buffer.from(s).toString('base64url')).join('.')
   const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}
   await context.addInitScript(([key,v])=>localStorage.setItem(key,JSON.stringify(v)),['sb-'+base.hostname.split('.')[0]+'-auth-token',{access_token:token,refresh_token:'isolated',expires_at:exp,user}])
   const videos=[],favorites=[],events=[],banners=[],prayers=[];let uploads=0
   const profile={id:uid,full_name:'Pessoa de teste isolado',role:role==='admin'?'admin':'member',status:'approved',birth_date:'1990-01-01',onboarding_completed_at:'2026-01-01'}
   const notification={id:note,title:'Notificação de teste isolado',description:'Mensagem sintética',published_at:new Date().toISOString(),category:'Avisos',notification_reads:[]}
   await context.route(url=>url.origin===base.origin,async route=>{
    const req=route.request(),url=new URL(req.url()),table=url.pathname.split('/').at(-1),method=req.method()
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS'}
    if(method==='OPTIONS')return route.fulfill({status:204,headers})
    if(url.pathname.startsWith('/storage/v1/object/')&&method==='POST'){uploads++;return route.fulfill({headers,json:{Key:url.pathname}})}
    if(table==='user')return route.fulfill({headers,json:user})
    const records={worship_videos:videos,notification_favorites:favorites,events,home_banners:banners,prayer_requests:prayers}
    if(records[table]&&method==='POST'){
     const body=req.postDataJSON(),item={id:crypto.randomUUID(),...(Array.isArray(body)?body[0]:body)}
     if(table==='notification_favorites')item.notifications=notification
     records[table].push(item)
     return route.fulfill({headers,status:201,json:req.headers().accept?.includes('vnd.pgrst.object')?item:[item]})
    }
    if(records[table]&&method==='DELETE'){const id=url.searchParams.get('id')?.replace('eq.',''),i=records[table].findIndex(r=>r.id===id),row=records[table].splice(i,1)[0];return route.fulfill({headers,json:row})}
    if(records[table]&&method==='PATCH'){const id=url.searchParams.get('id')?.replace('eq.',''),row=records[table].find(r=>r.id===id);Object.assign(row,req.postDataJSON());return route.fulfill({headers,json:row})}
    const rows={...records,profiles:[profile],department_members:role==='admin'?[]:[{department_id:dept,role}],departments:[{id:dept,title:'Louvor',is_worship:true}],church_settings:[{id:'church',address:'Endereço de teste'}],pastors:[],service_times:[{id:'t',title:'Culto',weekday:2,service_time:'20:00'},{id:'q',title:'Culto',weekday:4,service_time:'20:00'},{id:'d',title:'Culto',weekday:0,service_time:'19:00'}],home_reminders:[{id:'reminder',title:'Recado de teste',description:'Orientação sintética',event_date:'2099-12-31',visible:true}],notifications:[notification]}
    return route.fulfill({headers,json:table==='secretary_metrics'?{members:1,gifts_delivered:0,gifts_pending:1}:rows[table]??[]})
   })
   const page=await context.newPage();page.setDefaultTimeout(30000);page.on('dialog',d=>d.accept());const issues=[];page.on('pageerror',e=>issues.push(e.message))
   async function enable(){if(width<791)await page.getByRole("button",{name:"Abrir menu",exact:true}).click();const button=page.locator(".mode-switch:visible");if((await button.innerText()).includes("Ativar"))await button.click();else if(width<791)await page.getByRole("button",{name:"Fechar menu",exact:true}).click()}
   if(role==='admin'){
    await page.goto(origin+'/app',{waitUntil:'domcontentloaded'})
    await enable()
    await page.getByText('Próximo culto',{exact:true}).waitFor()
    await page.getByRole('heading',{name:'Recado importante',exact:true}).waitFor()
    await page.getByRole('button',{name:'Adicionar evento especial'}).click()
    await page.getByLabel('Título',{exact:true}).fill('Evento especial de teste')
    await page.getByRole('button',{name:'Salvar registro'}).click()
    await page.getByRole('heading',{name:'Evento especial de teste',exact:true}).waitFor()
    assert.equal(events[0].category,'Eventos especiais')
    await page.goto(origin+'/app/painel',{waitUntil:'domcontentloaded'});await enable()
    await page.getByRole('link',{name:'Controle do App',exact:true}).waitFor()
    await page.locator('.metrics article').first().waitFor()
    assert.equal(await page.locator('.metrics article').count(),1)
    assert.equal(await page.locator('.admin-menu').isVisible(),false)
    await page.screenshot({path:'tests/artifacts/painel-'+width+'.png',fullPage:true})
    await page.goto(origin+'/app/painel/home_banners',{waitUntil:'domcontentloaded'});await enable()
    await page.getByRole('button',{name:'Novo registro'}).click()
    await page.locator('input[type=file]').setInputFiles('public/icons/social/instagram.png')
    await page.getByRole('button',{name:'Salvar registro'}).click()
    await page.getByText('Registro salvo.',{exact:true}).waitFor()
    assert.equal(banners[0].title,null);assert.match(banners[0].image_url,/^obpc-media\//);assert.equal(uploads,1)
    await page.reload({waitUntil:'domcontentloaded'});await enable()
    await page.getByRole('button',{name:'Editar',exact:true}).click()
    assert.equal(await page.locator('#field-image_url').inputValue(),banners[0].image_url)
   }
   if(role==='leader'){
    await page.goto(origin+'/app/louvor',{waitUntil:'domcontentloaded'})
    await page.getByRole('button',{name:'Publicar vídeo individual'}).click()
    await page.getByLabel('Link do vídeo do YouTube').fill('https://youtu.be/abcdefghijk')
    await page.getByRole('button',{name:'Publicar vídeo',exact:true}).click()
    await page.getByText('Vídeo publicado.',{exact:true}).waitFor()
    assert.equal(videos[0].youtube_url,'https://www.youtube.com/watch?v=abcdefghijk')
    await page.getByText('Gerenciar Louvor',{exact:true}).click()
    await page.getByLabel('O que deseja editar?').selectOption('worship_videos')
    await page.getByRole('button',{name:'Editar',exact:true}).click()
    await page.getByLabel('Título',{exact:true}).fill('Vídeo editado')
    await page.getByRole('button',{name:'Salvar registro'}).click()
    await page.getByRole('heading',{name:'Vídeo editado',exact:true}).waitFor()
    await page.getByRole('button',{name:'Excluir',exact:true}).click()
    await page.getByText('Registro excluído.',{exact:true}).waitFor()
    assert.equal(videos.length,0)
   }
   if(role==='member'){
    await page.goto(origin+'/app/notificacoes',{waitUntil:'domcontentloaded'})
    await page.getByRole('button',{name:'Favoritar notificação'}).click()
    await page.getByRole('button',{name:'Remover dos favoritos',exact:true}).waitFor()
    await page.reload({waitUntil:'domcontentloaded'})
    await page.getByRole('button',{name:'Favoritos',exact:true}).click()
    await page.getByRole('heading',{name:'Notificação de teste isolado',exact:true}).waitFor()
    await page.getByRole('button',{name:'Remover dos favoritos',exact:true}).click()
    await page.getByText('Nenhuma notificação para os filtros selecionados.').waitFor()
    await page.goto(origin+'/app/acao-social#oracao',{waitUntil:'domcontentloaded'})
    await page.getByLabel('Pedido de oração',{exact:true}).fill('Pedido privado sintético para teste.')
    await page.getByRole('button',{name:'Enviar pedido'}).click()
    await page.getByText('Pedido enviado. Somente os responsáveis autorizados poderão acessá-lo.').waitFor()
    assert.equal(prayers.length,1);assert.equal(prayers[0].anonymous,false)
    assert.equal(await page.locator('nav a[href="/app/oracao"]').count(),0)
   }
   assert.deepEqual(issues,[])
   await context.close()
   console.log('Fluxos '+role+' '+width+'px OK (API isolada)')
  }
 }
}finally{await browser.close()}


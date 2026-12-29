import assert from 'node:assert/strict'
import fs from 'node:fs'
import {chromium} from 'playwright-core'
const origin='http://127.0.0.1:5173',base=new URL(process.env.VITE_SUPABASE_URL)
const titles=JSON.parse(fs.readFileSync('tests/louvores-fornecidos.json','utf8'))
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 for(const width of [390,768,1280]){
  const c=await browser.newContext({viewport:{width,height:900},colorScheme:'dark',serviceWorkers:'block'}),p=await c.newPage(),errors=[]
  p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message))
  // Real public backend; no recordings are played.
  for(const route of ['/app','/app/departamentos','/app/redes-sociais','/app/acao-social','/app/contribuicoes','/app/versiculo','/app/configuracoes']){
   await p.goto(origin+route);await p.locator('main h1').first().waitFor()
   await p.getByRole('status',{name:'Inicializando aplicativo'}).waitFor({state:'hidden'})
   await p.waitForTimeout(1200)
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,route+' overflow '+width)
   const broken=await p.locator('main img').evaluateAll(imgs=>imgs.filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src))
   assert.deepEqual(broken,[],route)
  }
  await p.getByRole('button',{name:'ENVIAR',exact:true}).click();await p.getByRole('alert').getByText('Escreva sua sugestão antes de enviar.').waitFor()
  const message='Sugestão: oração, bênção & união? #igreja'
  await p.getByLabel('Sua sugestão',{exact:true}).fill(message)
  await p.evaluate(()=>{window.open=(url)=>{window.__draft=url;return null}})
  await p.getByRole('button',{name:'ENVIAR',exact:true}).click()
  const draft=new URL(await p.evaluate(()=>window.__draft))
  assert.equal(draft.searchParams.get('text'),message);assert.equal(draft.pathname,'/5515991852582')
  const web=new URL(await p.getByRole('link',{name:'abrir WhatsApp Web'}).getAttribute('href'))
  assert.equal(web.searchParams.get('text'),message);assert.equal(web.searchParams.get('phone'),'5515991852582')
  assert.equal(await p.getByRole('link',{name:'WhatsApp da Ação Social'}).count(),0)
  await p.goto(origin+'/app/redes-sociais');await p.getByRole('link',{name:/Spotify/}).waitFor()
  assert.equal(await p.getByRole('link',{name:/Spotify/}).getAttribute('href'),'https://open.spotify.com/user/31rjc4r3xbg7f4ac36h6uulwprqy')
  await p.goto(origin+'/app');await p.locator('.home-hero>img').waitFor()
  assert.ok(!(await p.locator('.home-hero>img').getAttribute('src')).includes('/icons/church.webp'))
  assert.equal(await p.getByRole('heading',{name:'Horários dos cultos',exact:true}).count(),0)
  const sectionOrder=await p.locator('.home-main-logo,.home-section').evaluateAll(es=>es.map(e=>e.className.includes('home-main-logo')?'logo':e.querySelector('h2')?.textContent))
  assert.ok(sectionOrder.indexOf('Pastores')>sectionOrder.indexOf('logo'))
  assert.deepEqual(errors,[])
  await c.close();console.log('Visitante, imagens, Spotify, sugestões e navegação '+width+' OK')

  for(const role of ['member','admin']){
   const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:'dark',serviceWorkers:'block'})
   const uid='e6bd78d7-2ded-4aa8-8b3c-025bc2f8c520',dept='9f6d9383-fb76-4a65-8799-217396161ac4'
   const exp=Math.floor(Date.now()/1000)+3600,user={id:uid,role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{}}
   const token=['{"alg":"HS256","typ":"JWT"}',JSON.stringify({sub:uid,exp}),'isolated'].map(v=>Buffer.from(v).toString('base64url')).join('.')
   await ctx.addInitScript(([key,val])=>localStorage.setItem(key,JSON.stringify(val)),['sb-'+base.hostname.split('.')[0]+'-auth-token',{access_token:token,refresh_token:'isolated',expires_at:exp,user}])
   const songs=titles.map((title,i)=>({id:'song-'+i,title,department_id:dept,youtube_url:'https://www.youtube.com/watch?v=abcdefghijk',...(title==='500 Graus'?{spotify_url:'https://open.spotify.com/intl-pt/track/7qSzexUzL3H8Fqic0jwDDL?si=teste'}:{})})),pastors=[]
   const rows={profiles:[{id:uid,full_name:'Teste isolado',role,status:'approved',phone:'15999999999',birth_date:'1990-01-01',onboarding_completed_at:'2026-01-01'}],department_members:[],departments:[{id:dept,is_worship:true,title:'Louvor'}],worship_songs:songs,pastors,church_settings:[{id:'settings',banner_url:'/icons/acervo/0-0.png'}],notifications:[{id:'notice',title:'Publicação isolada',description:'Orientação de teste',related_path:'/app/conteudos/worship_videos/video'}],worship_videos:[{id:'video',title:'Vídeo isolado',department_id:dept,youtube_url:'https://www.youtube.com/watch?v=abcdefghijk'}]}
   await ctx.route(url=>url.origin===base.origin,async r=>{
    const req=r.request(),u=new URL(req.url()),t=u.pathname.split('/').at(-1),method=req.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS'}
    if(method==='OPTIONS')return r.fulfill({status:204,headers})
    if(u.pathname.startsWith('/storage/v1/object/public/'))return r.fulfill({headers,contentType:'image/png',body:fs.readFileSync('public/icons/social/instagram.png')})
    if(u.pathname.startsWith('/storage/v1/object/')&&method==='POST')return r.fulfill({headers,json:{Key:u.pathname}})
    if(t==='user')return r.fulfill({headers,json:user})
    if(t==='pastors'&&method==='POST'){const d=req.postDataJSON(),row={id:crypto.randomUUID(),...(Array.isArray(d)?d[0]:d)};pastors.push(row);return r.fulfill({headers,json:[row]})}
    if(t==='pastors'&&method==='DELETE'){const row=pastors.pop();return r.fulfill({headers,json:row})}
    if(t==='pastors'&&method==='PATCH'){Object.assign(pastors[0],req.postDataJSON());return r.fulfill({headers,json:pastors[0]})}
    return r.fulfill({headers,json:rows[t]??[]})
   })
   const page=await ctx.newPage(),issues=[];page.on('pageerror',e=>issues.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(20000)
   await page.goto(origin+'/app/louvor');await page.getByRole('button',{name:'LOUVORES',exact:true}).click()
   await page.getByText('99 louvores',{exact:true}).waitFor()
   assert.equal(await page.getByRole('button',{name:/^(Avisos|Repertórios|Escalas|Playlists|Vídeos)$/}).count(),0)
   assert.equal(await page.locator('.song-search svg').count(),1)
   await page.getByRole('searchbox',{name:'Pesquisar louvores'}).fill('aguas')
   await page.getByRole('heading',{name:'Águas Purificadoras',exact:true}).waitFor()
   assert.equal(await page.locator('.record-card').count(),1)
   await page.getByRole('searchbox',{name:'Pesquisar louvores'}).fill('nao-existe-no-catalogo')
   await page.getByText('Nenhum louvor encontrado.').waitFor()
   await page.getByRole('searchbox',{name:'Pesquisar louvores'}).fill('')
   const shown=await page.locator('.record-card h3').allTextContents()
   assert.deepEqual(shown,[...titles].sort((a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base',numeric:true})))
   await page.getByRole('button',{name:'Spotify',exact:true}).click()
   await page.getByRole('heading',{name:'500 Graus',exact:true}).waitFor()
   await page.getByRole('button',{name:'Carregar player do Spotify'}).click()
   assert.equal(await page.locator('iframe.spotify').getAttribute('src'),'https://open.spotify.com/embed/track/7qSzexUzL3H8Fqic0jwDDL')
   assert.equal(await page.getByRole('link',{name:'Abrir no Spotify'}).getAttribute('href'),'https://open.spotify.com/intl-pt/track/7qSzexUzL3H8Fqic0jwDDL?si=teste')
   await page.getByRole('button',{name:'YouTube',exact:true}).click()
   assert.equal(await page.getByRole('link',{name:'Abrir no YouTube'}).count(),titles.length)
   await page.screenshot({path:'tests/artifacts/revisao-louvores-'+role+'-'+width+'.png'})
   await page.goto(origin+'/app/notificacoes');await page.getByRole('heading',{name:'Publicação isolada'}).waitFor()
   assert.equal(await page.locator('main select,main input,main button').count(),0)
   await page.getByRole('link',{name:/Publicação isolada/}).click();await page.getByRole('heading',{name:'Vídeo isolado'}).waitFor()
   assert.ok(await page.getByRole('link',{name:'Abrir no YouTube'}).count())
   if(role==='admin'){
    if(width<791)await page.getByRole('button',{name:'Abrir menu'}).click()
    await page.getByRole('button',{name:'GESTOR',exact:true}).click()
    // Client navigation preserves the intentional member-first state on reload.
    await page.getByRole('link',{name:'Início',exact:true}).filter({visible:true}).first().click()
    await page.getByRole('link',{name:'Gerenciar pastores e fotografias'}).click()
    await page.getByRole('button',{name:/Novo registro/}).click()
    await page.getByLabel('Nome',{exact:true}).fill('Pastora teste isolado')
    await page.locator('input[type=file]').setInputFiles('public/icons/social/instagram.png')
    await page.getByLabel('Ordem de apresentação',{exact:true}).fill('2')
    await page.getByRole('button',{name:'Salvar registro',exact:true}).click()
    await page.waitForFunction(()=>!document.querySelector('form.editor'))
    assert.equal(pastors.length,1);assert.match(pastors[0].image_url,/^obpc-media\//);assert.equal(pastors[0].position,2)
    await page.getByRole('button',{name:'Editar',exact:true}).click()
    await page.getByRole('button',{name:'Retirar imagem desta publicação',exact:true}).click()
    await page.getByLabel('Ordem de apresentação',{exact:true}).fill('1')
    await page.getByRole('button',{name:'Salvar registro',exact:true}).click()
    await page.waitForFunction(()=>!document.querySelector('form.editor'))
    assert.equal(pastors[0].image_url,null);assert.equal(pastors[0].position,1)
    await page.getByRole('button',{name:'Editar',exact:true}).click()
    await page.locator('input[type=file]').setInputFiles('public/icons/social/youtube.png')
    await page.getByRole('button',{name:'Salvar registro',exact:true}).click()
    await page.waitForFunction(()=>!document.querySelector('form.editor'))
    assert.ok(pastors[0].image_url.startsWith('obpc-media/'))
    await page.getByRole('button',{name:'Excluir',exact:true}).click()
    await page.getByText('Registro excluído.',{exact:true}).waitFor()
    assert.equal(pastors.length,0)
    if(width<791)await page.getByRole('button',{name:'Abrir menu'}).click()
    await page.getByRole('button',{name:'MEMBRO',exact:true}).click()
    assert.equal(await page.getByRole('link',{name:'Gerenciar pastores e fotografias'}).count(),0)
   }else assert.equal(await page.locator('.mode-switch').count(),0)
   assert.deepEqual(issues,[]);await ctx.close();console.log('Pesquisa, catálogo, notificações e permissões '+role+' '+width+' OK (API isolada)')
  }
 }
}finally{await browser.close()}

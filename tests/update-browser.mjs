import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const project = new URL(process.env.VITE_SUPABASE_URL)
const browser = await chromium.launch({channel:'msedge',headless:true})
const origin='http://127.0.0.1:5173'
const department='da051eef-673d-4b1e-839d-2d1a752f8fc8'
const userId='3c0fb972-8a8c-4b91-8e64-98004ebcb130'
try {
 for(const width of [390,1280]) {
  let playlist,video
  for(const role of ['visitor','leader','member']) {
   const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'})
   const profile={id:userId,full_name:'Conta de teste',role:'member',status:'approved',birth_date:'1990-01-01',onboarding_completed_at:'2026-01-01'}
   if(role!=='visitor'){
    const exp=Math.floor(Date.now()/1000)+3600
    const token=['{"alg":"HS256","typ":"JWT"}',JSON.stringify({sub:userId,exp}),'isolated'].map(value=>Buffer.from(value).toString('base64url')).join('.')
    const user={id:userId,role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{}}
    await context.addInitScript(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),['sb-'+project.host.split('.')[0]+'-auth-token',{access_token:token,refresh_token:'stub',expires_at:exp,token_type:'bearer',user}])
   }
   const queried=[]
   await context.route(url=>url.origin===project.origin,async route=>{
    const request=route.request()
    const path=new URL(request.url()).pathname.split('/').at(-1)
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers})
    queried.push(path)
    if(path==='worship_videos'&&request.method()==='POST'){assert.equal(role,'leader');video={id:crypto.randomUUID(),...request.postDataJSON()};return route.fulfill({headers,json:[video]})}
    if(path==='publish_worship_link'){
     assert.equal(role,'leader')
     const args=request.postDataJSON()
     assert.equal(args.target,department)
     playlist={id:crypto.randomUUID(),department_id:department,title:'Playlist do Louvor',youtube_url:args.youtube_link,description:args.guidance,state:'published'}
     return route.fulfill({headers,json:playlist.id})
    }
    const rows={
     profiles:[profile],department_members:[{department_id:department,role}],departments:[{id:department,title:'Louvor',is_worship:true,current_playlist_id:playlist?.id}],
     worship_playlists:playlist?[playlist]:[],worship_videos:video?[video]:[],pastors:[{id:'pastor',name:'Pastor de teste',description:'Descricao cadastrada',image_url:'/icons/church.webp'}],
     church_settings:[{id:'church',banner_url:'/icons/acervo/0-0.png',youtube:'https://www.youtube.com/@example',whatsapp:'https://wa.me/5515999999999'}],
    }
    return route.fulfill({headers,json:rows[path] ?? []})
   })
   const page=await context.newPage()
   page.setDefaultTimeout(15000)
   const issues=[]
   page.on('pageerror',error=>issues.push(error.message))
   if(role==='visitor'){
    await page.goto(origin)
    await page.getByRole('heading',{name:/Boas-vindas/}).waitFor()
    await page.getByRole('img',{name:/Logo oficial/}).waitFor()
    await page.getByRole('link',{name:'Sou visitante'}).click()
    await page.waitForURL('**/app')
    await page.getByRole('link',{name:'Início',exact:true}).filter({visible:true}).waitFor()
    assert.ok(await page.locator('a[href="/app"][aria-current="page"]').count())
    await page.getByRole('heading',{name:'Pastor de teste'}).waitFor()
    assert.equal(await page.getByRole('heading',{name:'Acesso rápido'}).count(),0)
    await page.getByRole('heading',{name:'Calendário da igreja'}).waitFor()
    if(width<790) await page.getByRole('button',{name:'Abrir menu'}).click()
    assert.equal(await page.locator('a[href="/app/avisos"],a[href="/app/galeria"]').count(),0)
    assert.equal(await page.getByRole('heading',{name:/Últimos avisos/}).count(),0)
    await page.goto(origin+'/app/pesquisa?q=galeria')
    await page.waitForResponse(response=>response.url().includes('/rest/v1/events'))
    assert.ok(!queried.includes('gallery')&&!queried.includes('announcements'))
   }else{
    await page.goto(origin+'/app/louvor')
    const section=page.getByRole('region',{name:'Estamos ensaiando'})
    if(role==='member')await section.waitFor()
    if(role==='leader'){
     await page.getByRole('button',{name:'Publicar vídeo individual',exact:true}).click()
     await page.getByLabel('Link do vídeo do YouTube').fill('https://www.youtube.com/watch?v=abcdefghijk')
     await page.getByLabel('Título (opcional)',{exact:true}).fill('Vídeo de teste isolado')
     await page.getByRole('button',{name:'Publicar vídeo',exact:true}).click()
     await page.getByRole('heading',{name:'Vídeo de teste isolado',exact:true}).waitFor()
     await page.getByRole('button',{name:'Fechar publicação de vídeo'}).click()
     await page.getByRole('button',{name:'Publicar playlist',exact:true}).click()
     for(const [id,guidance] of [['PLFirst123456','Primeira orientação'],['PLSecond123456','Segunda orientação']]){
      await page.getByLabel('Link da playlist do YouTube').fill('https://www.youtube.com/playlist?list='+id)
      await page.getByLabel('Orientação (opcional)').fill(guidance)
      await page.getByRole('button',{name:'Publicar playlist',exact:true}).click()
      await section.getByText(guidance,{exact:true}).waitFor()
      assert.match(await section.getByRole('link',{name:'Abrir no YouTube'}).getAttribute('href'),new RegExp(id+'$'))
     }
    }else{
     await page.getByRole('heading',{name:'Vídeo de teste isolado',exact:true}).waitFor()
     await section.getByText('Segunda orientação',{exact:true}).waitFor()
     assert.match(await section.getByRole('link',{name:'Abrir no YouTube'}).getAttribute('href'),/PLSecond123456$/)
     assert.equal(await page.getByText('Gerenciar Louvor',{exact:true}).count(),0)
    }
   }
   assert.deepEqual(issues,[])
   await context.close()
  }
  console.log('OK: visitor, leader and member at '+width+'px')
 }
}finally{await browser.close()}

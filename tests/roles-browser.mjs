import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const project = new URL(process.env.VITE_SUPABASE_URL)
const server = await preview({preview:{host:'127.0.0.1',port:4178,strictPort:true}})
const origin = 'http://127.0.0.1:4178'
const social = 'da051eef-673d-4b1e-839d-2d1a752f8fc8'
const userId = '3c0fb972-8a8c-4b91-8e64-98004ebcb130'
let browser

try {
  browser = await chromium.launch(process.env.OBPC_CHROMIUM_PATH
    ? {executablePath:process.env.OBPC_CHROMIUM_PATH,headless:true}
    : {channel:'msedge',headless:true})
  for (const role of ['visitor','member','leader','admin']) {
    const context = await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark',serviceWorkers:'block'})
    const page = await context.newPage()
    const failures = []
    page.on('pageerror',(error) => failures.push(error.message))
    page.setDefaultTimeout(12000)
    const user = {id:userId,aud:'authenticated',role:'authenticated',email:'interface@example.test',app_metadata:{},user_metadata:{},created_at:'2026-01-01T12:00:00Z'}
    const profile = {id:userId,full_name:'Conta de Teste',status:'approved',role:role === 'admin' ? 'admin' : 'member',avatar_visible:true,avatar_path:null}
    let actions = []
    let connectionError = false
    let uploaded = false
    if (role !== 'visitor') {
      const expiration = Math.floor(Date.now()/1000)+3600
      const token = ['{"alg":"HS256","typ":"JWT"}',JSON.stringify({sub:userId,exp:expiration}), 'isolated'].map((part) => Buffer.from(part).toString('base64url')).join('.')
      const session = {access_token:token,refresh_token:'stub',token_type:'bearer',expires_at:expiration,user}
      await context.addInitScript(([key,value]) => localStorage.setItem(key,JSON.stringify(value)), ['sb-' + project.hostname.split('.')[0] + '-auth-token',session])
    }
    await context.route((url) => url.origin === project.origin,async (route) => {
      const request = route.request()
      const target = new URL(request.url()).pathname
      const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'}
      if (request.method() === 'OPTIONS') return route.fulfill({status:204,headers})
      const fixtures = {
        '/auth/v1/user':user,
        '/rest/v1/profiles':[profile],
        '/rest/v1/department_members':role === 'leader' ? [{department_id:social,role:'leader'}] : [],
        '/rest/v1/departments':[{id:social,title:'Ação Social',description:'Atuação da igreja.',is_social:true}],
        '/rest/v1/social_actions':actions,
      }
      if (target === '/rest/v1/social_actions') {
        await new Promise((resolve) => setTimeout(resolve,180))
        if (connectionError) return route.fulfill({status:503,headers,json:{code:'temporary',message:'Erro simulado de conexão'}})
      }
      if (target.startsWith('/storage/v1/object/church-avatars/') && request.method() === 'POST') {
        uploaded = true
        return route.fulfill({headers,json:{Key:target}})
      }
      if (target === '/rest/v1/rpc/save_own_avatar') {
        const change = request.postDataJSON()
        assert.equal(change.expected_picture,null)
        assert.equal(change.show_picture,true)
        assert.equal(uploaded,true)
        profile.avatar_path = change.picture
        return route.fulfill({status:204,headers})
      }
      if (target.startsWith('/storage/v1/object/sign/church-avatars/')) {
        return route.fulfill({headers,json:{signedURL:'/object/sign/church-avatars/fixture?token=local-test'}})
      }
      return route.fulfill({headers,json:fixtures[target] ?? []})
    })
    await page.goto(origin + '/app/acao-social')
    await page.getByRole('heading',{name:'Ação Social — Transformando Vidas'}).waitFor()
    await page.getByText('As ações registradas aparecerão aqui.').waitFor()
    const management = page.getByText('Gerenciar Ação Social',{exact:true})
    if (role === 'leader' || role === 'admin') {
      await management.click()
      await page.getByLabel('O que deseja editar?').selectOption('social_actions')
      await page.getByRole('button',{name:'Novo registro'}).click()
      await page.getByRole('button',{name:'Salvar registro'}).waitFor()
    } else assert.equal(await management.count(),0)
    actions = [{id:'action-ui',title:'Registro de verificação',action_date:'2026-02-14'}, {id:'invalid',action_date:'inválido'}]
    await page.reload()
    await page.getByText(/fevereiro · 1 registro/).click()
    await page.getByRole('heading',{name:'Registro de verificação'}).waitFor()
    connectionError = true
    await page.reload()
    await page.getByRole('button',{name:'Tentar novamente'}).waitFor()
    await page.getByRole('heading',{name:'Ação Social — Transformando Vidas'}).waitFor()
    if (role === 'member') {
      await page.goto(origin + '/app')
      const setup = page.getByRole('dialog',{name:'Personalize seu aplicativo'})
      await setup.getByRole('radio',{name:'Claro',exact:true}).check()
      await setup.getByRole('button',{name:'Configurar depois'}).click()
      await setup.waitFor({state:'hidden'})
      await page.reload()
      await page.getByRole('link',{name:'Meu perfil'}).click()
      await page.getByRole('button',{name:'Opções da foto de perfil'}).click()
      const chooser = page.waitForEvent('filechooser')
      await page.getByRole('button',{name:'Escolher da galeria'}).click()
      await (await chooser).setFiles(fileURLToPath(new URL('../public/icons/512.png',import.meta.url)))
      const crop = page.getByRole('dialog',{name:'Editar fotografia'})
      await crop.getByRole('button',{name:'Girar à direita'}).click()
      await crop.getByRole('button',{name:'Salvar foto'}).click()
      await page.getByText('Foto de perfil atualizada.').waitFor()
      assert.equal(uploaded,true)
    }
    assert.deepEqual(failures,[])
    await context.close()
    console.log('Ação Social verificada como ' + role + ' com dados, sem dados e com falha simulada de conexão.')
  }
} finally {
  await browser?.close()
  await new Promise((done) => { server.httpServer.close(done); server.httpServer.closeAllConnections() })
}

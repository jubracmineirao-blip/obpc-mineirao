import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const base=new URL(process.env.VITE_SUPABASE_URL),browser=await chromium.launch({channel:'msedge',headless:true})
try{for(const width of [390,1280]){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});let submitted
 await ctx.route(url=>url.origin===base.origin,async route=>{
 const request=route.request(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}
 if(request.method()==='OPTIONS')return route.fulfill({status:204,headers})
 if(new URL(request.url()).pathname.endsWith('/signup')){submitted=request.postDataJSON();return route.fulfill({headers,json:{id:'e395d4aa-cbc8-4ead-991d-fc4d592d9b91',aud:'authenticated',email:'fixture@example.test',identities:[]}})}
 return route.fulfill({headers,json:[]})
 })
 const p=await ctx.newPage();p.setDefaultTimeout(30000)
 await p.goto('http://127.0.0.1:5173/cadastro',{waitUntil:'domcontentloaded'})
 await p.getByLabel('Fotografia de perfil',{exact:true}).setInputFiles('public/icons/social/instagram.png')
 await p.getByLabel('Data de nascimento',{exact:true}).fill('1990-01-02')
 await p.getByLabel('Telefone ou WhatsApp',{exact:true}).fill('15999999999')
 await p.getByLabel('Nome completo',{exact:true}).fill('Cadastro sintético de teste')
 await p.getByLabel('E-mail',{exact:true}).fill('fixture@example.test')
 await p.getByLabel('Senha',{exact:true}).fill('SyntheticTest2026!')
 await p.getByLabel('Confirmar senha',{exact:true}).fill('DifferentTest2026!')
 await p.getByRole('button',{name:'Enviar cadastro'}).click()
 await p.getByText('As senhas informadas precisam ser iguais.').waitFor();assert.equal(submitted,undefined)
 await p.getByLabel('Confirmar senha',{exact:true}).fill('SyntheticTest2026!')
 await p.getByLabel('Eventos e programações especiais',{exact:true}).check()
 await p.getByRole('button',{name:'Enviar cadastro'}).click()
 await p.getByText('Confira seu e-mail para confirmar o cadastro. O acesso depende da aprovação da igreja.').waitFor()
 assert.equal(submitted.email,'fixture@example.test');assert.deepEqual(submitted.data.notification_categories,['Eventos']);assert.equal(submitted.data.role,undefined)
 await ctx.close();console.log('Cadastro '+width+'px: validação e payload OK (sem enviar e-mail)')
}}finally{await browser.close()}


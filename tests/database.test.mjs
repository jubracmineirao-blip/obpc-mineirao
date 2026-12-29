import { readFile, readdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'

const migrations = new URL('../supabase/migrations/', import.meta.url)

test('migrations, fluxo de aprovaÃ§Ã£o, permissÃµes e armazenamento', async () => {
  const db = await PGlite.create()
  try {
    // Estruturas mÃ­nimas fornecidas pelo Supabase em um projeto real.
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create schema storage;
      grant usage on schema auth, storage to anon, authenticated, service_role;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
      $$;
      create table auth.users (
        id uuid primary key, email text, is_anonymous boolean not null default false,
        invited_at timestamptz, email_confirmed_at timestamptz, raw_user_meta_data jsonb,
        raw_app_meta_data jsonb not null default '{}'::jsonb
      );
      create table storage.buckets (
        id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
      );
      create table storage.objects (
        id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner_id text
      );
      alter table storage.objects enable row level security;
      grant select, insert, delete on storage.objects to anon, authenticated;
    `)
    for (const file of (await readdir(migrations)).filter((entry) => entry.endsWith('.sql')).sort()) {
      await db.exec(await readFile(new URL(file, migrations), 'utf8'))
    }

    const { rows: [church] } = await db.query('select address from public.church_settings')
    assert.match(church.address, /Ermolau del Cistia/)
    const { rows:[daily] } = await db.query('select id,reference,verse_date from public.daily_verse')
    const { rows:[yesterday] } = await db.query('select id from public.recent_daily_verses order by verse_date desc limit 1')
    assert.ok(daily.reference)
    assert.notEqual(daily.id,yesterday.id)
    assert.equal((await db.query('select count(*)::int as total from public.verses where daily_position is not null')).rows[0].total,96)
    const { rows: [worship] } = await db.query('select id from public.departments where is_worship')
    const ids = Object.fromEntries(['admin', 'leader', 'vice', 'member', 'another', 'pending', 'blocked'].map((key) => [key, randomUUID()]))
    for (const [label,id] of Object.entries(ids)) {
      await db.query('insert into auth.users (id,email,email_confirmed_at,raw_user_meta_data) values ($1,$2,now(),$3)', [
        id, label + '@example.test', JSON.stringify({ full_name:'Conta ' + label, phone:'15999999999',birth_date:'1990-01-02', status:'approved', role:'admin' }),
      ])
    }
    const { rows: [pending] } = await db.query('select status, role from public.profiles where id=$1',[ids.pending])
    assert.deepEqual(pending, { status:'pending', role:'member' })

    const act = async (role, id, query, params = []) => {
      await db.exec('set role ' + role)
      try {
        await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id ?? ''])
        return await db.query(query,params)
      } finally { await db.exec('reset role') }
    }
    const member = (who, query, params) => act('authenticated', ids[who], query, params)
    const anon = (query, params) => act('anon', null, query, params)
    await db.query("update public.profiles set status='approved',role='admin' where id=$1",[ids.admin])

    const applicantId = randomUUID()
    await db.query('insert into auth.users (id,email,is_anonymous) values ($1,null,true)', [applicantId])
    const application = async (name) => {
      await db.exec('set role authenticated')
      try {
        await db.query("select set_config('request.jwt.claim.sub',$1,false)",[applicantId])
        await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:applicantId,role:'authenticated',is_anonymous:true})])
        return await db.query('select public.submit_member_application($1)',[name])
      } finally { await db.exec('reset role') }
    }
    await application('Solicitante sem email')
    const { rows:[applicationProfile] } = await db.query('select full_name,email,phone,status,role from public.profiles where id=$1',[applicantId])
    assert.deepEqual(applicationProfile,{full_name:'Solicitante sem email',email:null,phone:null,status:'pending',role:'member'})
    await application('Solicitante sem email corrigido')
    assert.equal((await act('authenticated',applicantId,"update public.profiles set status='approved' where id=$1 returning id",[applicantId])).rows.length,0)
    await member('admin',"update public.profiles set status='approved' where id=$1",[applicantId])
    assert.equal((await member('admin','select status from public.profiles where id=$1',[applicantId])).rows[0].status,'approved')
    await member('admin',"update public.profiles set status='blocked' where id=$1",[applicantId])
    await assert.rejects(() => application('Tentativa de reenvio'), /já está aprovada ou suspensa/)
    await member('admin',"update public.profiles set status='approved' where id=$1",[applicantId])

    assert.equal((await member('pending', "update public.profiles set status='approved', role='admin' where id=$1 returning id",[ids.pending])).rows.length,0)
    await db.query("update public.profiles set status='approved', role='admin' where id=$1",[ids.admin])
    assert.equal((await member('admin', "update public.profiles set status='approved' where id=$1 returning id",[ids.member])).rows.length,1)
    const { rows:[approvalNotice] } = await db.query('select title,description,send_push from public.notifications where user_id=$1',[ids.member])
    assert.deepEqual(approvalNotice,{title:'Sua solicita\u00e7\u00e3o na OBPC foi conclu\u00edda',description:'Seja bem-vindo(a)!',send_push:true})
    await db.query("update public.profiles set status='approved' where id = any($1::uuid[])",[[ids.leader,ids.vice,ids.another]])
    await db.query("update public.profiles set status='blocked' where id=$1",[ids.blocked])

    const { rows: [department] } = await member('admin',"insert into public.departments (title,is_public) values ('Departamento de teste',false) returning id")
    assert.equal((await member('admin',"update public.departments set description='EdiÃ§Ã£o verificada' where id=$1 returning id",[department.id])).rows.length,1)
    assert.equal((await anon('select id from public.departments where id=$1',[department.id])).rows.length,0)
    for (const [who, role] of [['leader','leader'],['vice','vice'],['member','member'],['blocked','member']]) {
      await member('admin','insert into public.department_members (department_id,user_id,role) values ($1,$2,$3)',[worship.id,ids[who],role])
    }
    assert.equal((await member('member','select * from public.department_directory($1)',[worship.id])).rows.length,3)
    assert.equal((await member('another','select * from public.department_directory($1)',[worship.id])).rows.length,0)
    assert.equal((await member('leader','select email from public.profiles')).rows.length,1)
    await assert.rejects(() => member('member','insert into public.department_members (department_id,user_id) values ($1,$2)',[department.id,ids.member]), /row-level security/)

    await member('admin',"insert into public.events (title,category,starts_at,is_public) values ('Culto teste','Cultos',now(),true)")
    await member('leader',"insert into public.events (title,category,starts_at,department_id) values ('Ensaio teste','Ensaios',now(),$1)",[worship.id])
    assert.equal((await anon('select title from public.events')).rows.length,1)
    assert.equal((await member('pending','select title from public.events')).rows.length,1)
    assert.equal((await member('member','select title from public.events')).rows.length,2)
    assert.equal((await member('another','select title from public.events')).rows.length,1)
    assert.equal((await member('blocked','select title from public.events')).rows.length,1)
    await assert.rejects(() => member('leader',"insert into public.events (title,category,starts_at,department_id) values ('Fora do escopo','Ensaios',now(),$1)",[department.id]), /row-level security/)
    assert.equal((await member('member','delete from public.events where department_id=$1 returning id',[worship.id])).rows.length,0)
    assert.equal((await member('vice',"update public.events set location='Sala' where department_id=$1 returning id",[worship.id])).rows.length,1)

    const { rows: [song] } = await member('leader',"insert into public.worship_songs (title,department_id) values ('Louvor teste',$1) returning id",[worship.id])
    const { rows: [rehearsal] } = await member('vice',"insert into public.rehearsals (title,starts_at,location,department_id) values ('Ensaio teste',now(),'Sala',$1) returning id",[worship.id])
    await member('leader','insert into public.rehearsal_songs (rehearsal_id,song_id) values ($1,$2)',[rehearsal.id,song.id])
    assert.equal((await member('member','select * from public.rehearsal_songs')).rows.length,1)
    assert.equal((await member('another','select * from public.rehearsal_songs')).rows.length,1)

    await member('leader',"insert into public.schedules (department_id,user_id,assignment,starts_at) values ($1,$2,'Voz',now()),($1,$3,'Som',now())",[worship.id,ids.member,ids.vice])
    assert.equal((await member('member','select assignment from public.schedules')).rows.length,1)
    assert.equal((await member('leader','select assignment from public.schedules')).rows.length,2)
    assert.equal((await member('another','select assignment from public.schedules')).rows.length,0)

    await member('member',"insert into public.prayer_requests (body) values ('Pedido reservado de teste')")
    assert.equal((await member('member','select body from public.prayer_requests')).rows.length,0)
    assert.equal((await member('leader','select body from public.prayer_requests')).rows.length,0)
    await assert.rejects(() => anon('select body from public.prayer_requests'), /permission denied/)
    await assert.rejects(() => member('member',"insert into public.prayer_requests (name,body,anonymous) values ('Nome','Pedido reservado',true)"), {code:'23514'})
    await member('admin','update public.profiles set prayer_access=true where id=$1',[ids.another])
    assert.equal((await member('another','select body from public.prayer_requests')).rows.length,1)

    const { rows:[album] } = await member('admin',"insert into public.gallery (title,category,department_id) values ('Ãlbum teste','Departamentos',$1) returning id",[worship.id])
    const path = 'photos/' + randomUUID() + '.jpg'
    await member('admin',"insert into storage.objects(bucket_id,name) values ('church-gallery',$1)",[path])
    await member('admin','insert into public.gallery_photos (gallery_id,storage_path) values ($1,$2)',[album.id,path])
    assert.equal((await anon('select name from storage.objects')).rows.length,0)
    assert.equal((await member('member','select name from storage.objects')).rows.length,1)
    assert.equal((await member('another','select name from storage.objects')).rows.length,0)
    await assert.rejects(() => member('member',"insert into storage.objects(bucket_id,name) values ('church-images','amostra.jpg')"), /row-level security/)

    const scopedPhoto = 'photos/' + album.id + '/' + randomUUID() + '.jpg'
    await member('leader',"insert into storage.objects(bucket_id,name,owner_id) values ('church-gallery',$1,$2)",[scopedPhoto,ids.leader])
    await member('leader','insert into public.gallery_photos (gallery_id,storage_path) values ($1,$2)',[album.id,scopedPhoto])
    await assert.rejects(() => member('another',"insert into storage.objects(bucket_id,name) values ('church-gallery',$1)",[scopedPhoto]), /row-level security/)
    const scopedVideo = 'photos/' + album.id + '/' + randomUUID() + '.mp4'
    await member('leader',"insert into storage.objects(bucket_id,name,owner_id) values ('church-gallery',$1,$2)",[scopedVideo,ids.leader])
    await member('leader','insert into public.gallery_photos (gallery_id,storage_path) values ($1,$2)',[album.id,scopedVideo])
    await assert.rejects(() => member('another',"insert into storage.objects(bucket_id,name) values ('church-gallery',$1)",[scopedVideo]), /row-level security/)
    const {rows:[galleryBucket]} = await db.query("select file_size_limit,allowed_mime_types from storage.buckets where id='church-gallery'")
    assert.equal(galleryBucket.file_size_limit,52428800)
    assert.ok(galleryBucket.allowed_mime_types.includes('video/mp4'))
    assert.equal((await member('member',"update public.institutional_pix set recipient='Teste',pix_key='chave-teste' returning id")).rows.length,0)
    await member('admin',"update public.institutional_pix set recipient='Teste',pix_key='chave-teste'")
    assert.deepEqual((await anon('select recipient,pix_key from public.institutional_pix')).rows,[{ recipient:'Teste',pix_key:'chave-teste' }])
    assert.equal((await anon('select id from public.daily_verse')).rows[0].id,daily.id)
    assert.equal((await member('admin',"update public.verses set reference='AlteraÃ§Ã£o' where id=$1 returning id",[daily.id])).rows.length,0)
    assert.equal((await anon("select leader_label from public.departments where title='Intercessão'")).rows[0].leader_label,'Elisangela Pedroso')
    const avatarPath = ids.member + '/' + randomUUID() + '.webp'
    await member('member',"insert into storage.objects(bucket_id,name) values ('church-avatars',$1)",[avatarPath])
    await member('member','select public.save_own_avatar($1,false,null)',[avatarPath])
    assert.deepEqual((await member('member','select avatar_path,avatar_visible from public.profiles')).rows,[{avatar_path:avatarPath,avatar_visible:false}])
    assert.equal((await member('another',"select name from storage.objects where bucket_id='church-avatars'")).rows.length,0)
    await assert.rejects(() => member('another','select public.save_own_avatar($1,true,null)',[avatarPath]), { code:'42501' })
    await assert.rejects(() => member('member','select public.save_own_avatar(null,true,null)'), { code:'40001' })
    await member('member','select public.save_own_avatar(null,false,$1)',[avatarPath])
    await member('member',"delete from storage.objects where bucket_id='church-avatars' and name=$1",[avatarPath])
    const { rows:[socialDepartment] } = await db.query('select id from public.departments where is_social')
    await member('admin',"insert into public.department_members(department_id,user_id,role) values ($1,$2,'leader')",[socialDepartment.id,ids.leader])
    await member('leader',"insert into public.social_actions(title,action_date) values ('AÃ§Ã£o de teste',current_date)")
    await member('leader',"insert into public.social_campaigns(title,objective) values ('Campanha de teste','Objetivo de teste')")
    assert.equal((await member('leader',"update public.social_campaigns set description='Alterada' where title='Campanha de teste' returning id")).rows.length,1)
    assert.equal((await member('member',"update public.social_campaigns set description='Sem acesso' where title='Campanha de teste' returning id")).rows.length,0)
    await member('admin','delete from public.department_members where department_id=$1 and user_id=$2',[socialDepartment.id,ids.leader])
    await member('member','select public.complete_onboarding()')
    assert.ok((await member('member','select onboarding_completed_at from public.profiles')).rows[0].onboarding_completed_at)
    await member('leader',"select public.save_department_details($1,'Novo resumo',null,null)",[worship.id])
    await assert.rejects(() => member('another',"select public.save_department_details($1,'Fora da equipe',null,null)",[worship.id]), { code:'42501' })
    const { rows:[playlist] } = await member('leader',"insert into public.worship_playlists(department_id,title,youtube_url) values ($1,'Playlist teste','https://www.youtube.com/playlist?list=PLtest123456') returning id",[worship.id])
    await member('leader','insert into public.worship_playlist_songs(playlist_id,song_id,position) values ($1,$2,1)',[playlist.id,song.id])
    await assert.rejects(() => member('another','select public.set_worship_playlist($1,false)',[playlist.id]), { code:'42501' })
    await assert.rejects(() => member('leader','select public.set_worship_playlist($1,false)',[playlist.id]), {code:'23514'})
    await member('leader',"update public.worship_playlists set state='published' where id=$1",[playlist.id])
    await member('leader','select public.set_worship_playlist($1,false)',[playlist.id])
    assert.equal((await member('member','select current_playlist_id from public.departments where id=$1',[worship.id])).rows[0].current_playlist_id,playlist.id)
    assert.equal((await member('another','select id from public.worship_playlist_songs')).rows.length,1)

    await member('admin',"update public.donation_options set pix_key='chave-apenas-no-teste' where destination='Ação Social'")
    assert.equal((await anon('select pix_key from public.donation_options where pix_key is not null')).rows.length,1)
    assert.equal((await member('member',"update public.donation_options set pix_key='alteraÃ§Ã£o indevida' returning id")).rows.length,0)

    const subscription = (who, suffix) => member(who,
      'insert into public.push_subscriptions (endpoint,p256dh,auth_key) values ($1,$2,$3)',
      ['https://fcm.googleapis.com/test/' + suffix, 'A'.repeat(87), 'A'.repeat(22)])
    await subscription('member','member')
    await subscription('another','another')
    await subscription('pending','pending')
    await member('member',"insert into public.notification_preferences (category,enabled) values ('Avisos',false)")
    await member('leader',"insert into public.announcements (title,description,category,notify_members,department_id) values ('Aviso teste','AlteraÃ§Ã£o no ensaio','Louvor',true,$1)",[worship.id])
    assert.equal((await member('member',"select id from public.notifications where title='Aviso teste'")).rows.length,1)
    assert.equal((await member('another','select id from public.notifications where announcement_id is not null')).rows.length,0)
    await assert.rejects(() => member('member','select * from public.claim_obpc_pushes()'), /permission denied/)
    const leased = await act('service_role',null,'select * from public.claim_obpc_pushes()')
    assert.equal(leased.rows.length,6)
    for (const row of leased.rows) assert.match(row.endpoint,/\/(member|another)$/)
    assert.equal((await act('service_role',null,'select * from public.claim_obpc_pushes()')).rows.length,0)
    for (const row of leased.rows) await act('service_role', null, 'select public.finish_obpc_push($1,$2)', [row.notification_id, row.subscription_id])

    await member('admin',"update public.profiles set status='approved' where id=$1",[ids.pending])
    const { rows:[pendingApproval] } = await member('pending','select title,description,send_push from public.notifications where user_id=$1',[ids.pending])
    assert.deepEqual(pendingApproval,{title:'Sua solicita\u00e7\u00e3o na OBPC foi conclu\u00edda',description:'Seja bem-vindo(a)!',send_push:true})
    const pendingDelivery = await act('service_role',null,'select * from public.claim_obpc_pushes()')
    assert.equal(pendingDelivery.rows.length,1)
    assert.match(pendingDelivery.rows[0].endpoint,/\/pending$/)
    await member('member',"select public.save_personal_details('Primeiro Nome', null, 'female', null)")
    assert.deepEqual((await member('member','select role,gender,phone from public.profiles')).rows,[{role:'member',gender:'female',phone:null}])
    await assert.rejects(() => member('member',"select public.save_personal_details('Nome Teste', null, 'male', $1)",[ids.another + '/' + randomUUID() + '.jpg']), (error) => error.code === '42501')

    const {rows:[future]} = await member('admin',"insert into public.events(title,category,starts_at,is_public) values ('Culto futuro de teste','Cultos',now() + interval '2 days',true) returning id")
    await member('member','insert into public.event_attendance(event_id,attending) values ($1,true)',[future.id])
    assert.equal((await member('another','select id from public.event_attendance')).rows.length,0)
    await member('member','update public.event_attendance set attending=false where event_id=$1',[future.id])
    await member('leader','insert into public.event_songs(event_id,song_id,position) values ($1,$2,1)',[future.id,song.id])
    assert.equal((await member('another','select id from public.event_songs')).rows.length,1)

    await member('member','insert into public.favorites(song_id) values ($1)',[song.id])
    assert.equal((await member('member','select song_id from public.favorites')).rows.length,1)
    assert.equal((await member('another','select song_id from public.favorites')).rows.length,0)
    await member('another','insert into public.favorites(song_id) values ($1)',[song.id])
    assert.equal((await member('another','select song_id from public.favorites')).rows.length,1)

    await member('another','insert into public.department_requests(department_id) values ($1)',[worship.id])
    const {rows:[request]} = await member('leader','select id,status from public.department_requests where user_id=$1',[ids.another])
    assert.equal(request.status,'pending')
    assert.equal((await member('member','select id from public.department_requests')).rows.length,0)
    await member('leader',"update public.department_requests set status='accepted' where id=$1",[request.id])
    assert.equal((await member('another','select id from public.department_members where department_id=$1',[worship.id])).rows.length,1)
    assert.equal((await member('another','select id from public.event_songs')).rows.length,1)

    await member('member',"insert into public.community_requests(kind,body) values ('help','SolicitaÃ§Ã£o privada de teste')")
    assert.equal((await member('leader','select id from public.community_requests')).rows.length,0)
    assert.equal((await member('admin','select id from public.community_requests')).rows.length,1)
    await assert.rejects(() => anon('select body from public.community_requests'),/permission denied/)

    await member('leader',"insert into public.announcements(title,description,category,department_id,audience,notify_members) values ('LideranÃ§as teste','Mensagem restrita','Louvor',$1,'leaders',true)",[worship.id])
    assert.equal((await member('member',"select id from public.announcements where audience='leaders'")).rows.length,0)
    assert.equal((await member('member',"select id from public.notifications where title='LideranÃ§as teste'")).rows.length,0)
    assert.equal((await member('leader',"select id from public.notifications where title='LideranÃ§as teste'")).rows.length,1)

    await member('member',"insert into public.notification_preferences(category,enabled) values ('Eventos',false)")
    const {rows:[optedOut]} = await member('admin',"insert into public.notifications(title,description,user_id,send_push,category) values ('ProgramaÃ§Ã£o de teste','Mensagem de teste',$1,true,'Eventos') returning id",[ids.member])
    const nextDeliveries = await act('service_role',null,'select * from public.claim_obpc_pushes()')
    assert.ok(nextDeliveries.rows.some((delivery) => delivery.notification_id === optedOut.id))
    assert.ok((await member('admin',"select id from public.admin_audit where resource='donation_options'")).rows.length > 0)
    assert.equal((await member('member','select id from public.admin_audit')).rows.length,0)

    await member('admin',"update public.church_settings set policy_version='teste-2',terms_url='https://example.test/termos',privacy_url='https://example.test/privacidade'")
    const metadata = { full_name:'Conta polÃ­tica',phone:'15999999999',birth_date:'1990-01-02',gender:'undisclosed' }
    const fixture = randomUUID()
    await assert.rejects(() => db.query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)',[fixture,'consent@example.test',JSON.stringify(metadata)]),/política de privacidade/)
    await db.query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)',[fixture,'consent@example.test',JSON.stringify({...metadata,policy_version:'teste-2'})])
    assert.equal((await db.query('select policy_version from public.profiles where id=$1',[fixture])).rows[0].policy_version,'teste-2')

    const internalId=randomUUID()
    await db.query('insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values ($1,$2,$3,$4)',[internalId,"internal@members.obpc.invalid",JSON.stringify({full_name:'Conta interna'}),JSON.stringify({obpc_auth_method:'member_name_password'})])
    assert.deepEqual((await db.query('select email,policy_version from public.profiles where id=$1',[internalId])).rows[0],{email:null,policy_version:null})
    const spoofId=randomUUID()
    await assert.rejects(() => db.query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)',[spoofId,"spoof@members.obpc.invalid",JSON.stringify({full_name:'Conta sem marca confiável'})]),/política de privacidade/)

    const preferenceId=randomUUID()
    await db.query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)',[preferenceId,'preferences@example.test',JSON.stringify({...metadata,policy_version:'teste-2',notification_categories:['Eventos'],role:'admin'})])
    const preferences=await db.query('select category,enabled from public.notification_preferences where user_id=$1',[preferenceId])
    assert.equal(preferences.rows.length,10)
    assert.deepEqual(preferences.rows.filter(p=>p.enabled).map(p=>p.category),['Eventos'])
    assert.equal((await db.query('select role from public.profiles where id=$1',[preferenceId])).rows[0].role,'member')
    const media=(await db.query("select id from public.departments where title=chr(77)||chr(237)||'dia'")).rows[0]
    await member('admin',"insert into public.department_members(department_id,user_id,role) values ($1,$2,'leader')",[media.id,ids.another])
    assert.ok((await member('another','select id from public.worship_playlists')).rows.length>0)
    assert.equal((await member('another',"update public.worship_playlists set title='Indevido' returning id")).rows.length,0)
    await assert.rejects(()=>member('another',"select public.publish_worship_link($1,'https://www.youtube.com/playlist?list=PLNoAccess1234',null)",[worship.id]),{code:'42501'})
    await assert.rejects(()=>member('member',"insert into public.home_reminders(title,event_date) values ('Indevido',current_date)"),{code:'42501'})
    const reminder=(await member('admin',"insert into public.home_reminders(title,event_date) values ('Lembrete de teste',current_date) returning id")).rows[0]
    assert.equal((await anon('select id from public.home_reminders where id=$1',[reminder.id])).rows.length,1)
    await member('admin','update public.home_reminders set visible=false where id=$1',[reminder.id])
    assert.equal((await anon('select id from public.home_reminders where id=$1',[reminder.id])).rows.length,0)
    await assert.rejects(()=>member('admin',"select public.claim_live_discovery('UCabcdefghijklmnopqrstuv')"),/permission denied/)
    assert.equal((await act('service_role',null,"select public.claim_live_discovery('UCabcdefghijklmnopqrstuv') as granted")).rows[0].granted,true)
    assert.equal((await act('service_role',null,"select public.claim_live_discovery('UCabcdefghijklmnopqrstuv') as granted")).rows[0].granted,false)


const video=(await member('leader',"insert into public.worship_videos(title,youtube_url,category,department_id) values ((chr(86)||chr(237)||'deo teste'),'https://www.youtube.com/watch?v=abcdefghijk',(chr(86)||chr(237)||'deo oficial'),$1) returning id",[worship.id])).rows[0]
    assert.equal((await member('member','select id from public.worship_videos where id=$1',[video.id])).rows.length,1)
    assert.equal((await member('member','delete from public.worship_videos where id=$1 returning id',[video.id])).rows.length,0)
    assert.equal((await member('vice','delete from public.worship_videos where id=$1 returning id',[video.id])).rows.length,0)
    assert.equal((await member('vice','update public.department_members set can_delete=true where user_id=$1 returning id',[ids.vice])).rows.length,0)
    await member('admin','update public.department_members set can_delete=true where user_id=$1 and department_id=$2',[ids.vice,worship.id])
    assert.equal((await member('vice','delete from public.worship_videos where id=$1 returning id',[video.id])).rows.length,1)
    const quick=(await member('vice',"select public.publish_worship_link($1,'https://www.youtube.com/playlist?list=PLPublishDelete123',null) as id",[worship.id])).rows[0]
    assert.equal((await member('vice','delete from public.worship_playlists where id=$1 returning id',[quick.id])).rows.length,1)
    assert.equal((await member('admin','select current_playlist_id from public.departments where id=$1',[worship.id])).rows[0].current_playlist_id,null)
    await member('admin','update public.department_members set can_delete=false where user_id=$1',[ids.vice])
    assert.equal((await member('vice','select private.department_manager($1,true) as permitted',[worship.id])).rows[0].permitted,false)
    assert.equal((await member('vice','select private.department_manager($1,false) as permitted',[worship.id])).rows[0].permitted,true)
    await member('member','insert into public.notification_favorites(notification_id) values ($1)',[optedOut.id])
    assert.equal((await member('member','select id from public.notification_favorites')).rows.length,1)
    assert.equal((await member('another','select id from public.notification_favorites')).rows.length,0)
    await assert.rejects(()=>member('another','insert into public.notification_favorites(notification_id) values ($1)',[optedOut.id]),{code:'42501'})
    await member('member','delete from public.notification_favorites where notification_id=$1',[optedOut.id])
    await member('admin',"insert into public.home_banners(image_url,title) values ('https://example.test/photo.jpg',null)")
    await member('admin',"insert into public.departments(image_url,title) values ('https://example.test/logo.jpg',null)")

    // Novas regras: leitura de ensaios, PIX independente, oraÃ§Ã£o identificada e avisos privados.
    assert.equal((await member('admin','select user_id from public.prayer_requests limit 1')).rows[0].user_id,ids.member)
    assert.equal((await member('member',"update public.donation_options set pix_key='indevida' returning id")).rows.length,0)
    await member('admin',"update public.donation_options set pix_key='social@example.test'")
    assert.equal((await anon('select pix_key from public.institutional_pix')).rows[0].pix_key,'chave-teste')
    assert.equal((await anon('select pix_key from public.donation_options where destination=\'Ação Social\'')).rows[0].pix_key,'social@example.test')
    await assert.rejects(()=>member('member',"insert into public.calendar_exceptions(exception_date,title) values ('2026-12-24','Indevido')"),{code:'42501'})
    const {rows:[exception]}=await member('admin',"insert into public.calendar_exceptions(exception_date,title) values ('2026-12-24','Cancelado') returning id")
    assert.equal((await anon('select title from public.calendar_exceptions')).rows[0].title,'Cancelado')
    await member('admin','delete from public.calendar_exceptions where id=$1',[exception.id])
    await db.query("update public.profiles set birth_date=(now() at time zone 'America/Sao_Paulo')::date - interval '25 years' where id=$1",[ids.member])
    await db.query('select private.notify_birthdays()')
    assert.equal((await member('admin',"select id from public.notifications where title='Aniversariante de hoje'")).rows.length,1)
    assert.equal((await member('member',"select id from public.notifications where title='Aniversariante de hoje'")).rows.length,0)
    assert.equal((await db.query('select private.notify_birthdays() as n')).rows[0].n,0)

    // PublicaÃ§Ãµes: ID estÃ¡vel apÃ³s ediÃ§Ã£o, exclusÃ£o em cascata e RLS do conteÃºdo.
    const supplied=JSON.parse(await readFile(new URL('./louvores-fornecidos.json',import.meta.url),'utf8'))
    assert.equal(supplied.length,99)
    for(const title of supplied) assert.equal((await member('member','select id from public.worship_songs where title=$1',[title])).rows.length,1)
    const again=(await readdir(migrations)).find(f=>f.endsWith('_catalogo_louvores_oficial.sql'))
    await db.exec(await readFile(new URL(again,migrations),'utf8'))
    assert.equal((await db.query('select count(*)::int n from public.worship_songs where title=any($1::text[])',[supplied])).rows[0].n,99)
const pub=(await member('leader',"insert into public.worship_videos(title,youtube_url,category,department_id) values ('Publicacao verificada','https://www.youtube.com/watch?v=abcdefghijk',(chr(86)||chr(237)||'deo oficial'),$1) returning id",[worship.id])).rows[0]
    const initialNotice=(await member('member','select id,title from public.notifications where video_id=$1',[pub.id])).rows[0]
    assert.ok(initialNotice)
    await member('leader',"update public.worship_videos set title='PublicaÃ§Ã£o editada',description='OrientaÃ§Ã£o revisada' where id=$1",[pub.id])
    const revised=(await member('member','select id,title,description from public.notifications where video_id=$1',[pub.id])).rows
    assert.equal(revised.length,1);assert.equal(revised[0].id,initialNotice.id);assert.equal(revised[0].description,'OrientaÃ§Ã£o revisada')
    assert.equal((await member('member',"update public.worship_videos set title='Indevido' where id=$1 returning id",[pub.id])).rows.length,0)
    await member('leader','delete from public.worship_videos where id=$1',[pub.id])
    assert.equal((await member('admin','select id from public.notifications where video_id=$1',[pub.id])).rows.length,0)
    const draft=(await member('leader',"insert into public.worship_playlists(title,department_id,state) values ('Rascunho protegido',$1,'draft') returning id",[worship.id])).rows[0]
    assert.equal((await member('member','select id from public.notifications where playlist_id=$1',[draft.id])).rows.length,0)
    await member('leader',"update public.worship_playlists set state='published' where id=$1",[draft.id])
    assert.equal((await member('member','select id from public.notifications where playlist_id=$1',[draft.id])).rows.length,1)
    await member('leader',"update public.worship_playlists set state='archived' where id=$1",[draft.id])
    assert.equal((await member('member','select id from public.notifications where playlist_id=$1',[draft.id])).rows.length,0)
    const privateEvent=(await member('admin',"insert into public.events(title,category,starts_at,is_public,department_id) values ('Evento privado protegido','Departamentos',now(),false,$1) returning id",[department.id])).rows[0]
    assert.equal((await member('another','select id from public.notifications where event_id=$1',[privateEvent.id])).rows.length,0)
    const pastor=(await member('admin',"insert into public.pastors(name,image_url,position) values ('Pastor somente teste','https://example.test/pastor.jpg',2) returning id")).rows[0]
    assert.equal((await member('member',"update public.pastors set position=3 where id=$1 returning id",[pastor.id])).rows.length,0)
    await member('admin','update public.pastors set image_url=null,position=1 where id=$1',[pastor.id])
    assert.equal((await anon('select image_url,position from public.pastors where id=$1',[pastor.id])).rows[0].image_url,null)


    await member('member',"update public.notification_preferences set enabled=true where category='Eventos'")
    const pushedEvent=(await member('admin',"insert into public.events(title,category,starts_at,is_public) values ('Agenda para push isolado','Cultos',now()+interval '1 day',true) returning id")).rows[0]
    await member('member','insert into public.event_attendance(event_id,attending) values($1,true)',[pushedEvent.id])
    await member('admin',"update public.events set starts_at=starts_at+interval '1 hour' where id=$1",[pushedEvent.id])
    const agendaNotice=(await member('member','select id from public.notifications where event_id=$1',[pushedEvent.id])).rows[0]
    let agendaPush=(await act('service_role',null,'select * from public.claim_obpc_pushes()')).rows.filter(r=>r.notification_id===agendaNotice.id)
    assert.equal(agendaPush.length,1);assert.match(agendaPush[0].endpoint,/\/member$/)
    await act('service_role',null,'select public.finish_obpc_push($1,$2)',[agendaPush[0].notification_id,agendaPush[0].subscription_id])
    await member('admin','update public.events set cancelled=true where id=$1',[pushedEvent.id])
    agendaPush=(await act('service_role',null,'select * from public.claim_obpc_pushes()')).rows.filter(r=>r.notification_id===agendaNotice.id)
    assert.equal(agendaPush.length,1)
    assert.equal((await member('member','select id from public.notifications where event_id=$1',[pushedEvent.id])).rows.length,1)

    // A mesma sessÃ£o perde acesso imediatamente apÃ³s bloqueio no banco.
    await member('admin',"update public.profiles set status='blocked' where id=$1",[ids.member])
    assert.equal((await member('member','select title from public.worship_songs')).rows.length,0)
    assert.equal((await member('member','select name from storage.objects')).rows.length,0)
  } finally { await db.close() }
})


alter table public.church_settings add column circular_logo_url public.image_reference;
alter table public.profiles
  add column avatar_visible boolean not null default true,
  add column onboarding_completed_at timestamptz;

create function private.save_personal_contact(person_name text, person_phone text, person_gender text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set full_name = trim(person_name), phone = nullif(trim(person_phone),''),
    gender = nullif(person_gender,'')
  where id = (select auth.uid()) and status in ('pending','approved');
  if not found then raise insufficient_privilege; end if;
end;
$$;
create function public.save_personal_contact(person_name text, person_phone text, person_gender text)
returns void language sql security invoker set search_path = '' as $$
  select private.save_personal_contact(person_name,person_phone,person_gender);
$$;
revoke all on function private.save_personal_contact(text,text,text) from public, anon, authenticated;
grant execute on function private.save_personal_contact(text,text,text) to authenticated;
revoke all on function public.save_personal_contact(text,text,text) from public, anon, authenticated;
grant execute on function public.save_personal_contact(text,text,text) to authenticated;

create function private.save_own_avatar(picture text, show_picture boolean, expected_picture text)
returns void language plpgsql security definer set search_path = '' as $$
declare holder uuid := (select auth.uid());
begin
  if holder is null or (picture is not null and (
    split_part(picture,'/',1) <> holder::text or not exists (
      select 1 from storage.objects where bucket_id = 'church-avatars' and name = picture
    )
  )) then raise insufficient_privilege; end if;
  update public.profiles set avatar_path = picture, avatar_visible = coalesce(show_picture,true)
    where id = holder and status in ('pending','approved') and avatar_path is not distinct from expected_picture;
  if not found then raise exception using errcode = '40001', message = 'A fotografia foi alterada em outra sessão ou a conta não pode ser editada.'; end if;
end;
$$;
create function public.save_own_avatar(picture text, show_picture boolean, expected_picture text)
returns void language sql security invoker set search_path = '' as $$
  select private.save_own_avatar(picture,show_picture,expected_picture);
$$;
revoke all on function private.save_own_avatar(text,boolean,text) from public, anon, authenticated;
grant execute on function private.save_own_avatar(text,boolean,text) to authenticated;
revoke all on function public.save_own_avatar(text,boolean,text) from public, anon, authenticated;
grant execute on function public.save_own_avatar(text,boolean,text) to authenticated;

create function private.complete_onboarding()
returns void language sql security definer set search_path = '' as $$
  update public.profiles set onboarding_completed_at = now()
  where id = (select auth.uid()) and status in ('pending','approved') and onboarding_completed_at is null;
$$;
create function public.complete_onboarding()
returns void language sql security invoker set search_path = '' as $$
  select private.complete_onboarding();
$$;
revoke all on function private.complete_onboarding() from public, anon, authenticated;
grant execute on function private.complete_onboarding() to authenticated;
revoke all on function public.complete_onboarding() from public, anon, authenticated;
grant execute on function public.complete_onboarding() to authenticated;

insert into public.departments(title,leader_label,is_public)
select 'Intercessão','Irmã Elisângela',true
where not exists (select 1 from public.departments where lower(trim(title))=lower('Intercessão'));

create function private.save_department_details(target uuid, summary text, published_contact public.https_url, picture public.image_reference)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.department_manager(target) then raise insufficient_privilege; end if;
  if length(summary)>10000 then raise invalid_parameter_value; end if;
  update public.departments set description=nullif(trim(summary),''), contact_url=published_contact, image_url=picture
    where id=target;
end;
$$;
create function public.save_department_details(target uuid, summary text, published_contact public.https_url, picture public.image_reference)
returns void language sql security invoker set search_path = '' as $$
  select private.save_department_details(target,summary,published_contact,picture);
$$;
revoke all on function private.save_department_details(uuid,text,public.https_url,public.image_reference) from public, anon, authenticated;
grant execute on function private.save_department_details(uuid,text,public.https_url,public.image_reference) to authenticated;
revoke all on function public.save_department_details(uuid,text,public.https_url,public.image_reference) from public, anon, authenticated;
grant execute on function public.save_department_details(uuid,text,public.https_url,public.image_reference) to authenticated;

create policy social_team_add_campaign on public.social_campaigns for insert to authenticated
  with check ((select private.social_manager()));
create policy social_team_edit_campaign on public.social_campaigns for update to authenticated
  using ((select private.social_manager())) with check ((select private.social_manager()));
create policy social_team_add_action on public.social_actions for insert to authenticated
  with check ((select private.social_manager()) and (gallery_id is null or exists (
    select 1 from public.gallery g where g.id = gallery_id and (g.is_public or private.department_manager(g.department_id))
  )));
create policy social_team_edit_action on public.social_actions for update to authenticated
  using ((select private.social_manager())) with check ((select private.social_manager()) and (gallery_id is null or exists (
    select 1 from public.gallery g where g.id = gallery_id and (g.is_public or private.department_manager(g.department_id))
  )));

create table public.institutional_pix (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null unique default true check (singleton),
  recipient text check (length(trim(recipient)) between 2 and 180),
  pix_key text check (length(trim(pix_key)) between 3 and 150),
  qr_url public.image_reference,
  created_at timestamptz not null default now(),
  check (num_nonnulls(recipient,pix_key) in (0,2)),
  check (qr_url is null or pix_key is not null)
);
alter table public.institutional_pix enable row level security;
revoke all on public.institutional_pix from anon, authenticated;
grant select on public.institutional_pix to anon, authenticated;
grant update(recipient,pix_key,qr_url) on public.institutional_pix to authenticated;
create policy read_institutional_pix on public.institutional_pix for select to anon, authenticated using (true);
create policy update_institutional_pix on public.institutional_pix for update to authenticated
  using ((select private.admin())) with check ((select private.admin()));
insert into public.institutional_pix(singleton) values (true);
create trigger audit_institutional_pix after update on public.institutional_pix
  for each row execute function private.audit_admin_operation();

create table public.worship_playlists (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  youtube_url public.https_url not null check (
    youtube_url ~ '^https://((www|m)\.)?youtube\.com/(playlist|watch)\?[^#]*list=[A-Za-z0-9_-]{10,150}(&|#|$)'
  ),
  image_url public.image_reference,
  description text,
  created_at timestamptz not null default now(),
  unique(id,department_id)
);
create index worship_playlists_department_idx on public.worship_playlists(department_id);
alter table public.worship_playlists enable row level security;
revoke all on public.worship_playlists from anon,authenticated;
grant select,insert,update,delete on public.worship_playlists to authenticated;
create policy read_worship_playlist on public.worship_playlists for select to authenticated using (
  private.department_member(department_id) or private.department_manager(department_id)
);
create policy add_worship_playlist on public.worship_playlists for insert to authenticated with check (
  private.worship_department(department_id) and private.department_manager(department_id)
);
create policy edit_worship_playlist on public.worship_playlists for update to authenticated using (
  private.department_manager(department_id)
) with check (private.worship_department(department_id) and private.department_manager(department_id));
create policy remove_worship_playlist on public.worship_playlists for delete to authenticated using (
  private.department_manager(department_id,true)
);

alter table public.departments add column current_playlist_id uuid;
alter table public.departments add foreign key(current_playlist_id,id)
  references public.worship_playlists(id,department_id) on delete set null (current_playlist_id);
create index department_current_playlist_idx on public.departments(current_playlist_id) where current_playlist_id is not null;

create table public.worship_playlist_songs (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.worship_playlists on delete cascade,
  song_id uuid not null references public.worship_songs on delete cascade,
  position integer not null check (position between 1 and 999),
  created_at timestamptz not null default now(),
  unique(playlist_id,position),
  unique(playlist_id,song_id)
);
create index worship_playlist_songs_song_idx on public.worship_playlist_songs(song_id);
alter table public.worship_playlist_songs enable row level security;
revoke all on public.worship_playlist_songs from anon,authenticated;
grant select,insert,update,delete on public.worship_playlist_songs to authenticated;
create policy read_worship_playlist_song on public.worship_playlist_songs for select to authenticated using (
  exists(select 1 from public.worship_playlists where id=playlist_id)
  and exists(select 1 from public.worship_songs where id=song_id)
);
create policy add_worship_playlist_song on public.worship_playlist_songs for insert to authenticated with check (
  exists(select 1 from public.worship_playlists p join public.worship_songs s on s.department_id=p.department_id
    where p.id=playlist_id and s.id=song_id and private.department_manager(p.department_id))
);
create policy edit_worship_playlist_song on public.worship_playlist_songs for update to authenticated using (
  exists(select 1 from public.worship_playlists where id=playlist_id and private.department_manager(department_id))
) with check (
  exists(select 1 from public.worship_playlists p join public.worship_songs s on s.department_id=p.department_id
    where p.id=playlist_id and s.id=song_id and private.department_manager(p.department_id))
);
create policy remove_worship_playlist_song on public.worship_playlist_songs for delete to authenticated using (
  exists(select 1 from public.worship_playlists where id=playlist_id and private.department_manager(department_id,true))
);

create function private.set_worship_playlist(playlist uuid, notify boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  select department_id into target from public.worship_playlists where id=playlist;
  if target is null or not private.department_manager(target) or not private.worship_department(target) then
    raise insufficient_privilege;
  end if;
  update public.departments set current_playlist_id=playlist where id=target;
  if coalesce(notify,false) and not exists(
    select 1 from public.notifications where department_id=target and title='Repertório de Louvor atualizado'
      and created_at > now()-interval '15 minutes'
  ) then
    insert into public.notifications(title,description,department_id,category,related_path,send_push)
    values ('Repertório de Louvor atualizado','Consulte a playlist e os louvores em ensaio no aplicativo.',target,'Louvor','/app/louvor',true);
  end if;
end;
$$;
create function public.set_worship_playlist(playlist uuid, notify boolean default false)
returns void language sql security invoker set search_path = '' as $$
  select private.set_worship_playlist(playlist,notify);
$$;
revoke all on function private.set_worship_playlist(uuid,boolean),public.set_worship_playlist(uuid,boolean) from public,anon,authenticated;
grant execute on function private.set_worship_playlist(uuid,boolean),public.set_worship_playlist(uuid,boolean) to authenticated;
create trigger audit_worship_playlists after insert or update or delete on public.worship_playlists
  for each row execute function private.audit_admin_operation();
create trigger audit_worship_playlist_songs after insert or update or delete on public.worship_playlist_songs
  for each row execute function private.audit_admin_operation();

-- B?blia Livre, ? 2018 Diego Santos, Mario S?rgio e Marco Teles.
-- CC BY 3.0 Brasil. https://ebible.org/porbr2018/copyright.htm
alter table public.verses alter column verse_date drop not null,
  add column daily_position integer unique check (daily_position > 0),
  add constraint verses_valid_slot check (num_nonnulls(verse_date,daily_position)=1);
alter policy read_published_verse on public.verses
  using (daily_position is not null or verse_date <= (now() at time zone 'America/Sao_Paulo')::date or (select private.admin()));
alter policy insert_admin on public.verses with check (daily_position is null and (select private.admin()));
alter policy update_admin on public.verses using (daily_position is null and (select private.admin()))
  with check (daily_position is null and (select private.admin()));
alter policy delete_admin on public.verses using (daily_position is null and (select private.admin()));
insert into public.verses(daily_position,reference,body) values
  (1,'G?nesis 1:1','No princípio criou Deus os céus e a terra.'),
  (2,'G?nesis 1:27','E criou Deus o ser humano à sua imagem, à imagem de Deus o criou; macho e fêmea os criou.'),
  (3,'Deuteron?mio 31:8','E o SENHOR é o que vai diante de ti; ele será contigo, não te deixará, nem te desamparará; não temas, nem te intimides.'),
  (4,'Josu? 1:9','Olha que te mando que te esforces e sejas valente: não temas nem desmaies, porque o SENHOR teu Deus será contigo onde quer que fores.'),
  (5,'1 Samuel 16:7','E o SENHOR respondeu a Samuel: Não olhes à sua aparência, nem à sua grande estatura, porque eu o rejeito; porque o SENHOR olha não o que o homem olha; pois que o homem olha o que está diante de seus olhos, mas o SENHOR olha o coração.'),
  (6,'Salmos 23:1','Salmo de Davi: O SENHOR é meu pastor, nada me faltará.'),
  (7,'Salmos 27:1','Salmo de Davi: O SENHOR é minha luz e minha salvação; a quem temerei? O SENHOR é a força da minha vida; de quem terei medo?'),
  (8,'Salmos 34:8','Experimentai e vede que o SENHOR é bom; bem-aventurado é o homem que nele confia.'),
  (9,'Salmos 37:5','Entrega teu caminho ao SENHOR; confia nele, e ele agirá,'),
  (10,'Salmos 46:1','Para o regente; dos filhos de Coré; sobre “Alamote”: Deus é nosso refúgio e fortaleza, um socorro bem presente na angústia.'),
  (11,'Salmos 51:10','Cria em mim um coração puro, ó Deus; e renova dentro de mim um espírito firme.'),
  (12,'Salmos 55:22','Entrega tua carga sobre o SENHOR, e ele te sustentará; ele jamais permitirá que o justo venha a cair.'),
  (13,'Salmos 62:5','Tu, porém, ó minha alma, espera em silêncio somente em Deus; porque ele é minha esperança.'),
  (14,'Salmos 90:12','Ensina [-nos ] a contar nossos dias, de maneira que alcancemos um coração sábio.'),
  (15,'Salmos 91:1','Aquele que habita no esconderijo do Altíssimo descansa à sombra do Todo-Poderoso.'),
  (16,'Salmos 100:5','Pois o SENHOR é bom, seu leal amor [dura ] para sempre; e sua fidelidade de geração em geração.'),
  (17,'Salmos 103:8','O SENHOR é misericordioso e cheio de compaixão, lento para irar-se, e grande em leal bondade.'),
  (18,'Salmos 118:24','Este é o dia que o SENHOR fez; jubilemos e nos alegremos nele.'),
  (19,'Salmos 119:105','[(Nun) ] : Tua palavra é lâmpada para os meus pés e luz para o meu caminho.'),
  (20,'Salmos 121:2','Meu socorro [vem ] do SENHOR, que fez o céu e a terra.'),
  (21,'Salmos 127:1','Cântico dos degraus, de Salomão: Se o SENHOR não edificar a casa, trabalham nela em vão seus construtores; se o SENHOR não guardar a cidade, o guarda vigia em vão.'),
  (22,'Salmos 130:5','Espero no SENHOR, a minha alma espera; e aguardo na sua palavra.'),
  (23,'Salmos 133:1','Cântico dos degraus, de Davi: Vede como é bom e agradável que os irmãos vivam em união!'),
  (24,'Salmos 139:14','Eu te louvarei, porque eu fui feito de modo temível e maravilhoso; maravilhosas são tuas obras; e minha alma sabe muito bem disso.'),
  (25,'Salmos 145:18','O SENHOR está perto de todos os que o invocam, de todos os que o invocam com sinceridade.'),
  (26,'Salmos 147:3','Ele sara os de quebrantados de coração, e põe curativo em suas feridas.'),
  (27,'Prov?rbios 3:5','Confia no SENHOR com todo o teu coração, e não te apoies no teu [próprio ] entendimento.'),
  (28,'Prov?rbios 4:23','Acima de tudo o que se deve guardar, guarda o teu coração; porque dele [procedem ] as fontes da vida.'),
  (29,'Prov?rbios 15:1','A resposta suave desvia o furor, mas a palavra pesada faz a ira aumentar.'),
  (30,'Prov?rbios 16:3','Confia tuas obras ao SENHOR, e teus pensamentos serão firmados.'),
  (31,'Prov?rbios 17:17','O amigo ama em todo tempo, e o irmão nasce para a adversidade.'),
  (32,'Isa?as 26:3','Tu guardarás em completa paz aquele que tem firme entendimento, pois ele confia em ti.'),
  (33,'Isa?as 40:31','Mas os que confiam no SENHOR renovarão as forças, subirão com asas como águias; correrão, e não se cansarão; caminharão, e não se fatigarão.'),
  (34,'Isa?as 41:10','Não temas, porque eu estou contigo; não te assombres, porque eu sou teu Deus. Eu te fortaleço, te ajudo, e te sustento com a minha mão direita de justiça.'),
  (35,'Isa?as 43:2','Quando passares pelas águas, estarei contigo; e [ao passares ] pelos rios, eles não te submergirão; quando passares pelo fogo, não te queimarás, nem a chamas arderão em ti.'),
  (36,'Isa?as 55:8','Pois os meus pensamentos não são os vossos pensamentos, nem os vossos caminhos os meus caminhos, diz o SENHOR.'),
  (37,'Isa?as 58:11','E o SENHOR te guiará continuamente, fartará a tua alma [mesmo ] em grandes secas, e fortalecerá teus ossos; e tu serás como um jardim regado, como um manancial de águas, cujas águas nunca faltam.'),
  (38,'Lamenta??es 3:23','Elas se renovam a cada manhã; grande é tua fidelidade.'),
  (39,'Miqueias 6:8','Ele já declarou a ti, ó ser humano, o que é bom; e que mais o SENHOR pede de ti, a não ser fazer o que é justo, amar a bondade, e andar humildemente com teu Deus?'),
  (40,'Habacuque 3:18','Mesmo assim eu me alegrarei no SENHOR, terei prazer no Deus de minha salvação.'),
  (41,'Mateus 5:9','Bem-aventurados os pacificadores, porque eles serão chamados filhos de Deus.'),
  (42,'Mateus 5:16','Assim brilhe vossa luz diante das pessoas, para que vejam vossas boas obras, e glorifiquem ao vosso Pai, que está nos céus.'),
  (43,'Mateus 6:21','Porque onde estiver vosso tesouro, ali estará também vosso coração.'),
  (44,'Mateus 6:33','Mas buscai primeiramente o reino de Deus e sua justiça, e todas essas coisas vos serão acrescentadas.'),
  (45,'Mateus 7:12','Portanto, tudo o que quiserdes que os outros vos façam, fazei-lhes vós também assim; porque esta é a Lei e os Profetas.'),
  (46,'Mateus 11:28','Vinde a mim todos vós que estais cansados e sobrecarregados, e eu vos farei descansar.'),
  (47,'Mateus 22:39','E o segundo, semelhante a este, [é ] : ‘Amarás teu próximo como a ti mesmo’.'),
  (48,'Mateus 28:20','ensinando-lhes a guardar todas as coisas que eu vos tenho mandado. E eis que eu estou convosco todos os dias, até o fim dos tempos. Amém.'),
  (49,'Marcos 10:27','Porém Jesus, olhando para eles, disse: “Para os seres humanos, é impossível; mas não para Deus; porque para Deus tudo é possível”.'),
  (50,'Lucas 1:37','Pois, para Deus, nenhuma palavra será impossível”.'),
  (51,'Lucas 6:31','E como vós quereis que as pessoas vos façam, também fazei-lhes vós da mesma maneira.'),
  (52,'Lucas 12:34','Pois onde estiver o vosso tesouro, ali estará também o vosso coração.'),
  (53,'Jo?o 1:5','E a luz brilha nas trevas; e as trevas não a compreenderam.'),
  (54,'Jo?o 3:16','Porque Deus amou o mundo de tal maneira, que deu o seu Filho unigênito, para que todo aquele que nele crê não pereça, mas tenha a vida eterna.'),
  (55,'Jo?o 8:12','Então Jesus falou-lhes outra vez, dizendo: “Eu sou a luz do mundo; quem me segue não andará em trevas, mas terá a luz da vida”.'),
  (56,'Jo?o 10:10','O ladrão não vem, senão para roubar, matar, e destruir; eu vim para que tenham vida, e [a ] tenham em abundância.'),
  (57,'Jo?o 13:34','Um novo mandamento eu vos dou: que vós ameis uns aos outros; assim como eu vos amei, também vós ameis uns aos outros.'),
  (58,'Jo?o 14:27','A paz eu vos deixo, minha paz eu vos dou; não dou como o mundo dá. Não se perturbe o vosso coração, nem tenha medo.'),
  (59,'Jo?o 15:5','Eu sou a videira, vós os ramos; quem está em mim, e eu nele, esse dá muito fruto; porque sem mim nada podeis fazer.'),
  (60,'Jo?o 16:33','Eu vos tenho dito essas coisas para que tenhais paz em mim; no mundo vós tereis aflição; mas tende bom ânimo; eu venci o mundo”.'),
  (61,'Romanos 5:8','Mas Deus prova o seu amor por nós através de Cristo haver morrido por nós, quando ainda éramos pecadores.'),
  (62,'Romanos 8:28','E sabemos que todas as coisas juntamente contribuem para o bem daqueles que amam a Deus, dos que são chamados segundo o seu propósito.'),
  (63,'Romanos 12:12','Alegrai-vos na esperança. Sede pacientes na aflição. Perseverai na oração.'),
  (64,'Romanos 12:21','Não sejas vencido pelo mal, mas vence o mal com o bem.'),
  (65,'Romanos 15:13','O Deus da esperança vos encha de toda alegria e paz na fé, para que abundeis em esperança no poder do Espírito Santo.'),
  (66,'1 Cor?ntios 13:13','E agora continuam a fé, a esperança, [e ] o amor, estes três; porém o maior destes é o amor.'),
  (67,'1 Cor?ntios 16:14','Todas as vossas coisas sejam feitas em amor.'),
  (68,'2 Cor?ntios 5:17','Portanto, se alguém está em Cristo, uma nova criatura [é ] ; as coisas velhas já passaram, eis que tudo se fez novo.'),
  (69,'2 Cor?ntios 9:7','Cada um [contribua ] como propôs em [seu ] coração, não com tristeza, ou por obrigação; porque Deus ama ao que dá com alegria.'),
  (70,'2 Cor?ntios 12:9','Mas ele me disse: “Minha graça te basta, porque meu poder se aperfeiçoa na fraqueza”. Por isso, com muito prazer, eu me orgulharei nas minhas fraquezas, para que o poder de Cristo habite em mim.'),
  (71,'G?latas 5:22','Mas o fruto do Espírito é: amor, alegria, paz, paciência, benignidade, bondade, fidelidade,'),
  (72,'G?latas 6:9','Porém não cansemos de fazer o bem, pois no tempo devido colheremos, se não desistirmos.'),
  (73,'Ef?sios 2:10','Pois nós fomos feitos por ele, criados em Cristo Jesus para as boas obras, que Deus preparou para que nelas andássemos.'),
  (74,'Ef?sios 4:32','Em vez disso, sede benignos uns com os outros, misericordiosos, perdoando-vos uns aos outros, como também Deus vos perdoou em Cristo.'),
  (75,'Ef?sios 6:10','Por fim, meus irmãos, fortalecei-vos no Senhor e na força do seu poder.'),
  (76,'Filipenses 1:6','E disto tenho certeza: aquele que começou em vós a boa obra irá completá-la até o dia de Jesus Cristo .'),
  (77,'Filipenses 2:4','Cada um seja atencioso, não [somente ] com o que é seu; mas que cada um dê atenção também ao que é dos outros.'),
  (78,'Filipenses 4:4','Alegrai-vos sempre no Senhor. Volto a dizer: alegrai-vos.'),
  (79,'Filipenses 4:13','Posso todas as coisas em Cristo que me fortalece.'),
  (80,'Colossenses 3:15','E a paz de Deus , para a qual também fostes chamados em um [só ] corpo, governe em vossos corações, e sede gratos.'),
  (81,'Colossenses 3:23','E tudo quanto fizerdes, fazei de coração, como para o Senhor, e não para as pessoas.'),
  (82,'1 Tessalonicenses 5:16','Alegrai-vos sempre.'),
  (83,'1 Tessalonicenses 5:18','Agradecei em tudo, pois essa é a vontade de Deus em Cristo Jesus para vós mesmos.'),
  (84,'2 Tim?teo 1:7','Pois Deus não nos deu espírito de medo; mas sim de força, de amor, e de moderação.'),
  (85,'Hebreus 4:16','Portanto, acheguemo-nos com confiança ao trono da graça, para que possamos receber misericórdia e encontrar graça para sermos socorridos no tempo adequado.'),
  (86,'Hebreus 10:24','e sejamos atenciosos uns para com os outros, a fim de incentivar o amor e as boas obras;'),
  (87,'Hebreus 11:1','Ora, a fé é a certeza das coisas que se esperam, e a prova das coisas que não se veem.'),
  (88,'Hebreus 13:8','Jesus Cristo é o mesmo ontem, hoje, e eternamente.'),
  (89,'Tiago 1:5','Se algum de vós tem falta de sabedoria, peça a Deus, que concede generosamente a todos sem repreender, e lhe será dada.'),
  (90,'Tiago 1:19','Portanto , meus amados irmãos , toda pessoa seja pronta para ouvir, tardia para falar, tardia para se irar;'),
  (91,'Tiago 1:22','e sede praticantes da palavra, e não somente ouvintes, enganando a vós mesmos.'),
  (92,'1 Pedro 4:8','Mas, acima de tudo, tende fervoroso amor uns para com os outros; porque o amor cobrirá uma multidão de pecados.'),
  (93,'1 Pedro 5:7','lançando sobre ele toda a vossa ansiedade; porque ele tem cuidado de vós.'),
  (94,'1 Jo?o 1:9','Se confessarmos nossos pecados, ele é fiel e justo para nos perdoar os pecados e nos purificar de toda injustiça.'),
  (95,'1 Jo?o 4:19','Nós o amamos, porque ele nos amou primeiro.'),
  (96,'Apocalipse 21:4','E Deus limpará toda lágrima dos olhos deles; e não haverá mais morte, nem pranto, nem clamor, nem mais haverá dor; porque as primeiras coisas [já ] passaram.”');

create view public.daily_verse with (security_invoker = true) as
with today as (select (now() at time zone 'America/Sao_Paulo')::date as day),
  bounds as (select count(*)::integer as total from public.verses where daily_position is not null)
select v.id, v.reference, v.body, v.reflection, v.daily_position, v.created_at, today.day as verse_date
from public.verses v cross join today cross join bounds
where v.daily_position = ((today.day - date '2026-01-01') % nullif(bounds.total,0) + bounds.total) % nullif(bounds.total,0) + 1;
grant select on public.daily_verse to anon, authenticated;
create view public.recent_daily_verses with (security_invoker = true) as
with days as (
  select (now() at time zone 'America/Sao_Paulo')::date - n as day
  from generate_series(1,95) n
), bounds as (select count(*)::integer as total from public.verses where daily_position is not null)
select v.id,v.reference,v.body,v.reflection,v.daily_position,days.day as verse_date
from public.verses v cross join days cross join bounds
where v.daily_position = ((days.day - date '2026-01-01') % nullif(bounds.total,0) + bounds.total) % nullif(bounds.total,0) + 1;
grant select on public.recent_daily_verses to anon, authenticated;
-- Keep department uploads associated with the album used to authorize storage access.
alter table public.gallery_photos drop constraint gallery_photos_storage_path_check;
alter table public.gallery_photos add constraint gallery_photos_storage_path_check check (
  storage_path ~ '^photos/[a-f0-9-]{36}\.(jpg|png|webp|avif)$'
  or storage_path ~ ('^photos/' || gallery_id::text || '/[a-f0-9-]{36}\.(jpg|png|webp|avif)$')
);
create function private.can_manage_album_file(path text, may_delete boolean default false)
returns boolean language sql stable security invoker set search_path = '' as $$
  select path ~ '^photos/[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp|avif)$' and exists (
    select 1 from public.gallery a
    where a.id::text=split_part(path,'/',2) and private.department_manager(a.department_id,may_delete)
  );
$$;
revoke all on function private.can_manage_album_file(text,boolean) from public,anon,authenticated;
grant execute on function private.can_manage_album_file(text,boolean) to authenticated;
create policy department_upload_album_file on storage.objects for insert to authenticated
  with check (bucket_id='church-gallery' and private.can_manage_album_file(name));
create policy department_delete_album_file on storage.objects for delete to authenticated
  using (bucket_id='church-gallery' and (
    (owner_id=(select auth.uid())::text and private.can_manage_album_file(name)) or private.can_manage_album_file(name,true)
  ));
create policy department_read_own_album_file on storage.objects for select to authenticated
  using (bucket_id='church-gallery' and private.can_manage_album_file(name));

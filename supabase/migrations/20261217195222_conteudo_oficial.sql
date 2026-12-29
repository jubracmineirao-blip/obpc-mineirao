-- Fonte institucional exclusiva: https://sites.google.com/view/obpc-vila-mineirao/obpc-vila-mineir%C3%A3o
insert into public.church_settings (name,address,maps_url,social_whatsapp,instagram,youtube,facebook,tiktok,social_description)
values ('OBPC – Vila Mineirão','R. Ermolau del Cistia, 1310 — Vila Mineirão, Sorocaba – SP','https://www.google.com/maps/search/?api=1&query=R.+Ermolau+del+Cistia+1310+Sorocaba','https://wa.me/5515991852582','https://www.instagram.com/obpc_mineirao/','https://youtube.com/@obpcvilamineiraosorocabasp','https://www.facebook.com/share/1Cv5G8LGTY/','https://www.tiktok.com/@obpc_vila_mineirao','O Projeto Ação Social & Evangelismo realiza ações mensais e recebe pedidos de apoio. O projeto também atua em parceria com o Tocando para Cristo.');

insert into public.service_times (weekday, service_time, title)
values (2,'20:00','Culto'), (4,'20:00','Culto'), (0,'19:00','Culto');

insert into public.pastors (name,title) values ('Mário Sérgio','Pastor dirigente'),('Miriam','Pastora dirigente');

insert into public.departments (title, description, leader_label, vice_label, source_url, is_worship)
values
('MENIBRAC',null,'Thaína Evangelista','Luciane Evangelista','https://sites.google.com/view/obpc-vila-mineirao/departamentos/menibrac',false),
('JUBRAC','Juventude em Cristo.','Lucas Ribeiro',null,'https://sites.google.com/view/obpc-vila-mineirao/departamentos/jubrac',false),
('UFEBRAC',null,'Danieli Mendes','Pastora Miriam','https://sites.google.com/view/obpc-vila-mineirao/departamentos/ufebrac',false),
('UMASBRAC',null,null,null,'https://sites.google.com/view/obpc-vila-mineirao/departamentos/umasbrac',false),
('Louvor','Ministério de Louvor.','José Junior','Danieli Mendes','https://sites.google.com/view/obpc-vila-mineirao/departamentos/louvor',true),
('Mídia',null,'Lauren Beraldo','Thiago Alves','https://sites.google.com/view/obpc-vila-mineirao/departamentos/m%C3%ADdia',false),
('Ação Social','Projeto Ação Social & Evangelismo.','Matheus Aquino',null,'https://sites.google.com/view/obpc-vila-mineirao/departamentos/a%C3%A7%C3%A3o-social',false),
('Tocando Para Cristo','Projeto de ensino de instrumentos musicais.','Samuel Tavares',null,'https://sites.google.com/view/obpc-vila-mineirao/departamentos/tocando-para-cristo',false);

insert into public.social_actions (title,month_key,description,source_url)
values
('Registro oficial de janeiro','2026-01-01',null,'https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/janeiro'),
('Registro oficial de fevereiro','2026-02-01',null,'https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/fevereiro'),
('Registro oficial de março','2026-03-01',null,'https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/mar%C3%A7o'),
('Registro oficial de abril','2026-04-01',null,'https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/abril'),
('Registro oficial de maio','2026-05-01',null,'https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/maio'),
('Registro oficial de junho','2026-06-01',null,'https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/junho'),
('Registro oficial de julho','2026-07-01',null,'https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/julho'),
('Arrecadação de alimentos para a Acridas','2026-08-01','Campanha divulgada para arrecadar alimentos não perecíveis, com prazo anunciado até 20 de agosto. A publicação previa uma visita à Acridas no quarto sábado do mês.','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/agosto'),
('Registro oficial de setembro','2026-09-01',null,'https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/setembro'),
('Registro oficial de outubro','2026-10-01','A página oficial anunciava a programação como “Em breve”.','https://sites.google.com/view/obpc-vila-mineirao/a%C3%A7%C3%A3o-social/outubro');

insert into public.donation_options (destination,description)
values ('Ação Social','Contribuição destinada ao Projeto Ação Social & Evangelismo.'),('Ofertas da igreja','Ofertas e contribuições para a igreja.');

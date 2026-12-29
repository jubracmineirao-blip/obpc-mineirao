-- Correções verificadas na edição Bíblia Livre de 2018 (eBible.org/porbr2018).
-- Restringe a atualização ao nome do livro na referência. O texto bíblico permanece intacto.
update public.verses v
set reference = books.correct_name || substr(v.reference,length(books.bad_name)+1)
from (values
 ('G?nesis','Gênesis'),('Deuteron?mio','Deuteronômio'),('Josu?','Josué'),
 ('Prov?rbios','Provérbios'),('Isa?as','Isaías'),('Lamenta??es','Lamentações'),
 ('Jo?o','João'),('1 Jo?o','1 João'),('1 Cor?ntios','1 Coríntios'),('2 Cor?ntios','2 Coríntios'),
 ('G?latas','Gálatas'),('Ef?sios','Efésios'),('2 Tim?teo','2 Timóteo')
) as books(bad_name,correct_name)
where v.daily_position is not null
  and left(v.reference,length(books.bad_name)+1)=books.bad_name || ' ';

-- A imagem só permanece vinculada se a chave já era a mesma.
update public.institutional_pix
set qr_url=case when pix_key='obpcmineirao23@gmail.com' then qr_url else null end,
    pix_key='obpcmineirao23@gmail.com',
    recipient=case when pix_key='obpcmineirao23@gmail.com' then coalesce(recipient,'OBPC MINEIRÃO') else 'OBPC MINEIRÃO' end
where singleton and pix_key is distinct from 'obpcmineirao23@gmail.com';
insert into public.departments(title,is_public)
select 'Culto no Lar',true
where not exists (select 1 from public.departments where lower(trim(title))='culto no lar');

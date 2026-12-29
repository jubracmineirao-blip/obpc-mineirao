-- Atualização de fotos dos departamentos a partir das páginas oficiais (26/12/2026).
-- Idempotente e não destrutiva: cria os álbuns ausentes e acrescenta fotos sem remover registros existentes.
begin;
do $import$
declare
  culto_department uuid;
  intercessao_department uuid;
  louvor_department uuid;
  culto_album uuid;
  intercessao_album uuid;
  louvor_album uuid;
begin
  select id into culto_department from public.departments where lower(title)='culto no lar' limit 1;
  select id into intercessao_department from public.departments where lower(title) like 'intercess%' limit 1;
  select id into louvor_department from public.departments where lower(title)='louvor' limit 1;
  if culto_department is null or intercessao_department is null or louvor_department is null then raise exception 'Departamento esperado não encontrado; nenhuma alteração confirmada.'; end if;
  insert into public.gallery(title,category,department_id,is_public) select 'Momentos de Culto no Lar - acervo oficial','Departamentos',culto_department,true where not exists(select 1 from public.gallery where department_id=culto_department and title='Momentos de Culto no Lar - acervo oficial');
  select id into culto_album from public.gallery where department_id=culto_department and title='Momentos de Culto no Lar - acervo oficial' order by created_at limit 1;
  insert into public.gallery(title,category,department_id,is_public) select 'Momentos de Intercessão - acervo oficial','Departamentos',intercessao_department,true where not exists(select 1 from public.gallery where department_id=intercessao_department and title='Momentos de Intercessão - acervo oficial');
  select id into intercessao_album from public.gallery where department_id=intercessao_department and title='Momentos de Intercessão - acervo oficial' order by created_at limit 1;
  select id into louvor_album from public.gallery where department_id=louvor_department and title='Momentos de Louvor · acervo oficial' order by created_at limit 1;
  if louvor_album is null then insert into public.gallery(title,category,department_id,is_public) values('Momentos de Louvor · acervo oficial','Departamentos',louvor_department,true) returning id into louvor_album; end if;
  insert into public.gallery_photos(gallery_id,image_url)
  select culto_album,p.image_url
  from (values
      ('https://sites.google.com/sitesv-images-rt/APXyLQfVLEdSkOcXV1lUhlcknnCqi023aT6_OvM00l0scKzOFYYNroBQ1TMyXl39R5nbtU7PhP7aO7pSTFMYe-iZ7K9DneldsZPOB4a-GTpmMqKr2wkbA00QZzyytSZ8RfKbzBmfDAkQ4b3B2upYzcyrwc3Ep4t1xcpCKZXXRwZrAEXF-cU1cG-Koq5wyUdTcD7E6XmvJejBM7OlsphVwLiiRy7B7IDMuZd-qGEzcC273O4=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQefzkqXXQ04URiz2eEq6KuUC46igiNmxJ36JD9wCt42Oe0MW91iOX9NJ86HuwhplwwO3DWW7tb4u71zwkbE2C0UiRsoBKxq4spCq_mcsr9T1EWKo6Nc3GUOD6t6nB1xsoHFIXw-vgv6I3MXK3Td6VmeEEMqIHzYIgo7KTsGbH2kewZLnribRtmhgz0JtcA=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQdidD4aTsiPjSRHhAIkObOEp6ep3B0y7EjRJd6r-cx9Dp4YyyyKi8U4IYE5JDcPb2qQatN3Ym5AF9EM5rAtZ4UhEwX7nPjx1mHHDou5pvWcUDlco8LmuQrgY91utgI7E69KYeia_RaqL-GMOaCGzFsoglDxBo6IatAobEUKiIlO0uS4i9W9gfFWbc6dUpQ=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQfunEt5uAIE0eMZjLdw70nz2GMW0_0_Fn9JphXJ7ie3pvYKZ9q9SllY5dE4DU3B5C_WuWrrF8qqbA2wpaQ694_Odh_8zpSfVEodxpoV7I3FzWaxuJa9LEQ1TIFXw99zE-BzTPvtddSw8iSupkJHU-nHxsLtvRfPthRXhHxOHszEDl9H9aHoN25PXtgZoUY=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQd6d09lUE8K08dHATaHs8a_R-pTv0ONUheFKq0Y-d0dChvhSIRG7nZL0FT1ZaUCE_wasBIAd5hWtqeez6sNCWoUyZgHkm3X0WKcoad-TXyzUQYBH_Y2TQOlOqfKsi80IH9C7R86SZEa_pciNYGDl3l7znji17KCxU-34wX7jRIs7fQsKS6AE4o5YvQ19Ss=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQd6cxXY-WuCeC5TRa5u0nXCWhz1rFSVd69Z0XzePRgjNr-8s5u8IBR7IF7sC1XmONTSTBOgeRlWXKQAW_WnYZ0C4ZpH7q4MHIlAfCh2NItVg8o1OK-bT-B7jLAmUyXgqxzhfjRihPW-tAY18q8uV7WgduQ14f0Exn5o5BmvPInwyIyGRUt4jAeeYwgj=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQc59ICb1ZT8Olb2d2Hu6V5IGvN6H3MTUDn2DPz6IDsP15TajSOPOARoDdSl4c1Pzwt_bviErE2pCKU4hRISDKmxspnS5lIphSbcDSKrsL0Pdb3EKthau3pdJSUbwBYLvtTsrO-dMBK6Iy6p9MXlr3cYkSNl0Zva_sfTlWzbN6hzAwnCknBBk_cpUxXb76U=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQfqXAoIencdlph_-sMdpDBM8JyqbLBebdjcGXC02BPjUJuUCPiVLibeQac99lQomD4W4rFOmfQwtc7IzXwPEQN6oRHNT0nsNksXb81wo2Lp96sTqhxk30hMzXBRAOfYg7N04ZIcofqp9cxdes2V-1BrG3RgAmOl4nU8aCRMVFU97JBcXfz2H_JC5qOQi2Y=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQcBSr1Bb_1fAM5HRp9dXFa0POJFw0eCXJP3w7FiIEEas0cGtnAwMO5FvwW1RPnx_g6CaCB8_6x8CoEJqVmDuNAtZM33jJWvImngsbyp2CdmUdnRaGzWN86nWFt2kX9Zv8lmAiZESqVzV00nCw7TrqUXU0jEzv4JXR2nUaLP5ENykb6FsxZyG7O-um6X5qs=w1280')
  ) as p(image_url)
  where not exists(select 1 from public.gallery_photos existing where existing.gallery_id=culto_album and existing.image_url=p.image_url);
  insert into public.gallery_photos(gallery_id,image_url)
  select intercessao_album,p.image_url
  from (values
      ('https://sites.google.com/sitesv-images-rt/APXyLQd8hSZTVU7dXDS9jP3yF-mhkImFicLoD3aLCcZZGbsc7qV_lBTnmnS5zcdo8bW3Y102_B34jAueDKOc5-AvcDU2x-W3Q4FQsYm-qaGpDGZs2CeQ5rQRdv46eWWlSCQbzlR9B81kz2rJmmOrWIMTDAGzpKBTWp3qDvcUW1x2-UCH4IbiF4Pc08T7Ol9QSBGz30wLV9B1sJriTmwMm6bxbjhLA2kYtzuoRnU86RfYFSE=w1280')
  ) as p(image_url)
  where not exists(select 1 from public.gallery_photos existing where existing.gallery_id=intercessao_album and existing.image_url=p.image_url);
  insert into public.gallery_photos(gallery_id,image_url)
  select louvor_album,p.image_url
  from (values
      ('https://sites.google.com/sitesv-images-rt/APXyLQcky-PrfgdV88w_2krdxn4z66qWfsAmWImJDMKFzFyd4iEWzdRLVfIThcYZWiMkOOv8FWTcnxpOZsDcMfiqdm6rETuRT1mgfcYXuMMKph8r_tmDYVRxk3_kgvIEE4bvKZILzwAIBYpn6MiZaLYKNWWEk2ocSitjMxHhupcQx559iRWEcAfto2U4lcc9UYlhkyoGVJryhCvpcwFdW6z9jgZ0ZDO2Oa53nbWdp_s4h5A=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQfWdEE3wK6uSQ2fb1qQ0EMMc1qm9Miq6G1F00M2coUwWESl9PlTK_t8vN9UmjQYqrkov2Y3IBhUGwsRIRQICWkeeaS3vcHrvzqb_zx5XY9ZmT11q8c_nvfxArYCasx7Btt2bwV2RUJykjZG4Gd3M2YiZm12djKN5AQrHYo7iJQuoi4NTfXsJXtJD-cdiySrImrMle2CdcBjUiqiA1jb97gXQs38r08wVxTWsMdp9cY=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQcdIO6lKJQ7s2fY4P0AHt2Axc9lKt0YiarOmrX2eMQO9EIKCKcFfvdUrVdyTc_SNysegiB2Z_2Nvxw073SIN4XIndb6M3vgYY3HihEHQv-W7ic-3ioLrZXNwiKKWDuBaoigWRQLX9TAfWDdwMlrw1DoYaUr69pHNQChhWDeQiSZglG_XyBmFzsrl88zJhRp7_8u0RDFZNzTI4XIh2-6WRYBWjK9l7XcXdY8HJ8K=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQdtIY71H7pFY2VYIcF5MStEYgvMHvL46G4mIuCqS5hE23AD8TIf8buv64hI8YeDOajUB_bzGh1Cjh8QXicM_vMqDY2HGHfhbTbvIRy4jqMWA6WswLPvCyURxZDwUS_ByqtUFS-tnK7ibBRRnMdJjHg59WkeWWqxRS0kWQoshgOpW9Vo8u7mxliThDLSjZU=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQcDfI6W9w8VTcRxFGi1Lwtz0bjATlY93jLmsNLU39fp8JVhq3P-sUBJRfRoe8mq6auIxmT75fDFYoj8p6muSH8xiUWtQz3R_sdVV2V7nLBDm7_hS4OHPJ6o5oNGSX5-2_-Zer3usXCaLpZlQcPDf0GZjo98cNI2sxZAbg7-ZQsN1hlZ7rC-N4Unk0OBwtZtNiYCQ5be3kSzbd0kXnZA_0IZ-XqlyB2frKouMg-5mag=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQeloQYCSYa-lmbTolubgwyTJnene-5nPDfFfLQUM4HAET3lmsq8h02X6t9EbcHJbFOXHbYGlHOFUVStpfqZARXLlJGwHnNn2z1OluIQthplJ3tHAweqtu0ZNZXooLpiPVbwPibKdabqLHLTEEYm_ip8jBl8XLfo39DekZWlUqLMJuneT-4ZTOIuNE0dN4qrutGVkuhgGzG8YMTUgYDdObYSo6Rd8GHTnJAidZiaEGg=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQeLrsFEgl69Or0nmxsupBBYUSdqgsxNt-zWagCNfEIUF8xDizIeOZ279BocvVdd5wiKyikrYq1-Yrb5R_AGcFtlLf1wy8FwLYyiCPXRRu-KPk2vHHWN0eYDGUtE-_-PDdVmo06VuDeLpuPH1sIxFCdIqsT5W0XePYGfs5iVnQD6F7MJ4m7kKUZqq8NuN9ol1kPrmeuiHRwtuoxenB6g1pBsZF-pmK528-M2FZcd=w1280'),
      ('https://sites.google.com/sitesv-images-rt/APXyLQc8IZS9ChLeajbMdUAuyNTC5k6a-jOHCL0I23w5N3bNpS0NO8UmBVT0gtZKKeUH_PT9qWqhQYyoxvk3356JtvOuHy0iMAawJWs51xPpENZu8vFiYcJqTyYyKDoDZ-6agPqUN30UDq0sll75jZbgUncPn65gM_KWJAf8w0HzBHPykWQRg3UDcQPCRjAlDMwF1sb0q6BQCn8Etx7--awroZhS2wOrKrrtbtBJraq6P80=w1280')
  ) as p(image_url)
  where not exists(select 1 from public.gallery_photos existing where existing.gallery_id=louvor_album and existing.image_url=p.image_url);
end
$import$;
commit;

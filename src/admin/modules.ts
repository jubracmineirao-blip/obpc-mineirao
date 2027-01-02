type Option = { value: string; label: string }
type Relation = { table: string; label: string; approved?: boolean; activeWorship?: boolean }
export type Field = { name: string; label: string; type?: 'text' | 'email' | 'date' | 'time' | 'datetime-local' | 'number' | 'textarea' | 'image' | 'url' | 'boolean' | 'select'; required?: boolean; options?: Option[]; relation?: Relation; defaultValue?: string | boolean }
export type Module = { table: string; label: string; title?: string; description?: string; fields: Field[]; scope?: 'department' | 'worship' | 'prayer' | 'social'; noCreate?: boolean; noDelete?: boolean; readOnly?: boolean }
const field = (name: string, label: string, type: Field['type'] = 'text', required = false): Field => ({ name, label, type, required })
const select = (name: string, label: string, values: string[], required = true): Field => ({
  ...field(name, label, 'select', required), options: values.map((value) => ({ value, label: value })),
})
const codes = (name: string, label: string, values: Record<string, string>): Field => ({
  ...field(name, label, 'select', true), options: Object.entries(values).map(([value, label]) => ({ value, label })),
})
const rel = (name: string, label: string, table: string, nameField: string, required = false, extra?: Partial<Relation>): Field => ({
  ...field(name, label, 'select', required), relation: { table, label: nameField, ...extra },
})
const title = field('title','Título','text',true)
const description = field('description','Descrição','textarea')
const image = field('image_url','Imagem','image')
const dateTime = field('starts_at','Data e hora (Sorocaba)','datetime-local',true)
const location = field('location','Local')
const department = rel('department_id','Departamento','departments','title')
const mandatoryDepartment = { ...department, required: true }
const worshipDepartment = rel('department_id', 'Departamento de louvor', 'departments', 'title', true, { activeWorship: true })
const publicField = field('is_public','Disponível para visitantes','boolean')
const person = rel('user_id','Integrante','profiles','full_name',true,{ approved: true })
const youtube = field('youtube_url','Link do YouTube','url')
const photo = field('image_url','Fotografia','image',true)

export const modules: Module[] = [
  {table:'home_reminders',label:'Lembretes do Início',fields:[title,description,field('event_date','Data','date',true),{...field('visible','Publicado','boolean'),defaultValue:true}]},
  { table:'home_banners',label:'Fotografias da página inicial',fields:[
    {...title,required:false},image,description,field('destination','Link HTTPS','url'),{...field('position','Posição','number',true),defaultValue:'1'},
    {...field('visible','Publicar no carrossel','boolean'),defaultValue:true},
  ] },
  { table:'department_requests',label:'Pedidos de participação',title:'applicant_label',scope:'department',noCreate:true,noDelete:true,fields:[
    codes('status','Decisão',{accepted:'Aceitar participação',rejected:'Recusar'}),
  ] },
  { table:'community_requests',label:'Solicitações e sugestões',title:'kind',scope:'social',noCreate:true,noDelete:true,fields:[
    codes('status','Situação',{pending:'Pendente',reviewed:'Analisada'}),
  ] },
  { table:'admin_audit',label:'Auditoria',title:'resource',noCreate:true,noDelete:true,readOnly:true,fields:[] },
  { table:'event_songs',label:'Repertórios dos cultos',title:'song_id',scope:'worship',fields:[
    rel('event_id','Culto na agenda','events','title',true),rel('song_id','Louvor','worship_songs','title',true),
    {...field('position','Posição','number',true),defaultValue:'1'},
  ] },
  { table:'profiles', label:'Integrantes', title:'full_name', noCreate:true, noDelete:true, fields:[
    field('full_name','Nome completo','text',true),field('phone','Telefone (opcional)','text'),field('birth_date','Data de nascimento','date'),field('registration_number','Matrícula oficial'),field('church_office','Cargo eclesiástico'),field('joined_on','Data de ingresso','date'),
    codes('status','Situação',{pending:'Pendente',approved:'Aprovado',rejected:'Recusado',blocked:'Bloqueado'}),
    codes('role','Acesso geral no aplicativo',{member:'Integrante',admin:'Administrador geral'}),field('prayer_access','Pode acessar pedidos de oração','boolean'),
  ] },
  { table:'departments',label:'Departamentos',fields:[
    {...title,required:false}, description, field('about_project','Sobre o Nosso Projeto (Ação Social)','textarea'), image, field('leadership_image_url','Fotografia da liderança','image'),field('vice_image_url','Fotografia da vice-liderança (separada)','image'), field('leader_label','Nome público da liderança'), field('vice_label','Nome público da vice-liderança'),
    field('source_url','Página oficial','url'),field('contact_url','Contato público autorizado','url'),{...publicField,defaultValue:true},field('is_worship','Usar na área Ensaios','boolean'),field('is_social','Usar no atendimento da Ação Social','boolean'),
  ] },
  { table:'department_members',label:'Vínculos',title:'user_id',fields:[
    mandatoryDepartment,person,codes('role','Função no departamento',{member:'Integrante',leader:'Líder',vice:'Vice-líder'}),
    field('can_delete','Autorizar o vice-líder a excluir conteúdos deste departamento','boolean'),
  ] },
  { table:'events',label:'Eventos',scope:'department',fields:[
    title,select('category','Categoria',['Cultos','Congressos','Campanhas','Reuniões','Eventos especiais','Departamentos','Ensaios','Ações sociais']),
    rel('program_id','Programação recorrente para exceção','department_programs','title'),field('program_date','Dia original da ocorrência','date'),dateTime,field('repeat_until','Repetir semanalmente até (opcional)','date'),location,description,image,department,publicField,field('registration_url','Link de inscrição','url'),field('cancelled','Evento cancelado','boolean'),
  ] },
  { table:'agenda_recurrences',label:'Regras recorrentes da agenda',fields:[
    title,select('category','Categoria',['Cultos','Congressos','Campanhas','Reuniões','Eventos especiais','Departamentos','Ensaios','Ações sociais']),
    {...codes('recurrence_type','Repetição',{monthly_nth_weekday:'Todo mês: semana específica e dia da semana',annual_date:'Todo ano: mesma data',annual_month_weekday:'Todo ano: todas as ocorrências deste dia da semana no mês',annual_last_weekday:'Todo ano: última ocorrência deste dia da semana no mês',date_range:'Uma programação com vários dias seguidos'}),defaultValue:'monthly_nth_weekday'},
    field('starts_on','A partir desta data','date',true),
    codes('weekday','Dia da semana',{0:'Domingo',1:'Segunda-feira',2:'Terça-feira',3:'Quarta-feira',4:'Quinta-feira',5:'Sexta-feira',6:'Sábado'}),
    codes('week_of_month','Semana do mês',{1:'1ª semana',2:'2ª semana',3:'3ª semana',4:'4ª semana',5:'5ª semana'}),
    field('start_time','Horário (opcional)','time'),field('end_on','Repetir até (opcional)','date'),location,description,mandatoryDepartment,{...publicField,defaultValue:true},
    {...field('active','Regra ativa','boolean'),defaultValue:true},
  ] },
  { table:'announcements',label:'Avisos',scope:'department',fields:[
    {...title,required:false},description,image,select('category','Categoria',['Geral','Pastores','Louvor','Departamentos','Ação Social','Eventos']),
    field('author_label','Nome do autor para publicação'),field('published_at','Publicar em (Sorocaba)','datetime-local'),
    department,publicField,{...codes('audience','Visibilidade',{public:'Público',members:'Integrantes',department:'Departamento',leaders:'Lideranças',administrators:'Administradores'}),required:false},
    field('expires_at','Expirar em (Sorocaba)','datetime-local'),field('attachment_url','Anexo autorizado (link HTTPS)','url'),
    field('pinned','Fixar aviso','boolean'),field('important','Aviso importante','boolean'),field('requires_read','Solicitar confirmação de leitura','boolean'),
    field('archived','Arquivado','boolean'),field('notify_members','Enviar notificação aos integrantes autorizados','boolean'),
  ] },
  { table:'church_settings',label:'Informações da igreja',title:'name',noCreate:true,noDelete:true,fields:[
    field('name','Nome da igreja','text',true),field('welcome','Boas-vindas','textarea'),field('history','História','textarea'),
    field('mission','Missão','textarea'),field('vision','Visão','textarea'),field('address','Endereço'),field('maps_url','Google Maps','url'),
    field('phone','Telefone'),field('whatsapp','WhatsApp da igreja','url'),field('social_whatsapp','WhatsApp da Ação Social','url'),
    field('instagram','Instagram','url'),field('youtube','YouTube','url'),field('facebook','Facebook','url'),field('tiktok','TikTok','url'),field('spotify','Spotify oficial','url'),field('spotify_image_url','Imagem oficial do Spotify','image'),
    field('instagram_image_url','Imagem do Instagram','image'),field('youtube_image_url','Imagem do YouTube','image'),field('facebook_image_url','Imagem do Facebook','image'),field('tiktok_image_url','Imagem do TikTok','image'),field('whatsapp_image_url','Imagem do WhatsApp','image'),field('logo_url','Logotipo oficial','image'),field('circular_logo_url','Nova logo circular','image'),field('banner_url','Foto da fachada','image'),field('pastors_image_url','Fotografia conjunta dos pastores','image'),field('social_description','Apresentação da Ação Social','textarea'),
    field('terms_url','Termos de uso','url'),field('privacy_url','Política de privacidade','url'),field('policy_version','Versão dos termos e da política'),
  ] },
  { table:'department_programs',label:'Programações recorrentes',scope:'department',fields:[title,mandatoryDepartment,codes('weekday','Dia da semana',{'0':'Domingo','1':'Segunda','2':'Terça','3':'Quarta','4':'Quinta','5':'Sexta','6':'Sábado'}),field('program_time','Horário (opcional)','time'),field('sequence','Ordem','number',true),description,publicField] },
  { table:'service_times',label:'Horários dos cultos',fields:[title,
    codes('weekday','Dia da semana',{'0':'Domingo','1':'Segunda','2':'Terça','3':'Quarta','4':'Quinta','5':'Sexta','6':'Sábado'}),
    field('service_time','Horário','time',true),
    {...field('calendar_enabled','Gerar ocorrência na agenda','boolean'),defaultValue:true},
  ] },
  { table:'pastors',label:'Pastores',title:'name',fields:[field('name','Nome','text',true),{...title,required:false},description,{...image,label:'Fotografia do pastor ou pastora'},{...field('position','Ordem de apresentação','number',true),defaultValue:'1'}] },
  { table:'worship_playlists',label:'Repertórios e playlists',scope:'worship',fields:[title,youtube,field('spotify_url','Link da playlist do Spotify','url'),description,{...image,label:'Miniatura oficial (opcional)'},worshipDepartment,
    rel('event_id','Culto ou evento','events','title'),field('scheduled_on','Data do repertório','date'),field('preparation_due','Preparar até','date'),field('musical_key','Tom geral (opcional)'),
    {...codes('state','Publicação',{draft:'Rascunho',published:'Publicado',archived:'Arquivado'}),defaultValue:'draft'},
  ] },
  { table:'worship_playlist_songs',label:'Músicas da playlist',scope:'worship',title:'position',fields:[
    rel('playlist_id','Playlist','worship_playlists','title',true),rel('song_id','Louvor','worship_songs','title',true),field('position','Ordem na playlist','number',true),
  ] },
  { table:'worship_songs',label:'Louvores',scope:'worship',fields:[
    title,field('artist','Artista ou ministério'),image,youtube,field('spotify_url','Link do Spotify','url'),
    field('description','Observações','textarea'),field('musical_key','Tom musical'),field('lyrics_url','Letra autorizada','url'),field('chords_url','Cifra autorizada','url'),field('rehearsed','Louvor já ensaiado','boolean'),select('status','Status',['Novo','Em preparação','Em ensaio','Pronto para o culto','Arquivado']),worshipDepartment,
  ] },
  { table:'rehearsals',label:'Ensaios',scope:'worship',fields:[title,dateTime,{...location,required:true},field('responsible','Responsável'),description,worshipDepartment,rel('active_song_id','Louvor em ensaio','worship_songs','title'),rel('playlist_id','Repertório','worship_playlists','title'),field('cancelled','Ensaio cancelado','boolean')] },
  { table:'rehearsal_songs',title:'song_id',label:'Repertório dos ensaios',scope:'worship',fields:[
    rel('rehearsal_id','Ensaio','rehearsals','title',true),rel('song_id','Louvor','worship_songs','title',true),
    {...field('position','Posição','number',true),defaultValue:'1'},
  ] },
  { table:'worship_videos',label:'Vídeos de louvor',scope:'worship',fields:[
    {...title,required:false},description,{...field('position','Ordem','number',true),defaultValue:'1'},select('category','Categoria',['Vídeo oficial','Vídeo de ensaio']),{...youtube,required:true},field('spotify_url','Link relacionado do Spotify','url'),worshipDepartment,rel('song_id','Louvor associado','worship_songs','title'),
  ] },
  { table:'social_actions',label:'Histórico social',scope:'social',fields:[
    {...title,required:false},field('action_date','Data exata da ação','date'),field('month_key','Mês de referência (primeiro dia)','date'),
    description,image, location,{...codes('status','Situação',{planned:'Planejada',completed:'Realizada',not_completed:'Não realizada',changed:'Alterada',cancelled:'Cancelada'}),required:false},field('results','Resultados','textarea'),field('source_url','Registro oficial','url'),rel('gallery_id','Álbum da ação','gallery','title'),
  ] },
  { table:'social_campaigns',label:'Campanhas sociais',fields:[
    {...title,required:false},field('objective','Objetivo','textarea'),description,image,field('items','Itens necessários','textarea'),
    field('starts_on','Início','date'),field('deadline','Prazo','date'),field('details','Informações adicionais','textarea'),
    field('goal_amount','Meta','number'),field('progress_amount','Arrecadado','number'),field('goal_unit','Unidade da meta'),
  ] },
  { table:'calendar_exceptions',label:'Exceções da agenda',fields:[field('exception_date','Data da exceção','date',true),field('occurrence_id','Ocorrência (* para todo o dia)','text',true),title,description] },
  { table:'donation_options',label:'PIX da Ação Social',noCreate:true,noDelete:true,fields:[field('display_name','Nome de exibição'),field('recipient','Beneficiário'),field('pix_email','E-mail PIX','email'),field('pix_key','Chave PIX'),field('qr_url','QR Code da Ação Social','image'),field('merchant_city','Cidade do beneficiário'),field('suggested_amounts','Valores sugeridos separados por vírgula'),field('description','Descrição','textarea')] },
  { table:'institutional_pix',label:'PIX institucional',noCreate:true,noDelete:true,fields:[
    field('display_name','Nome de exibição'),field('recipient','Nome de referência institucional'),field('pix_key','Chave PIX institucional'),field('qr_url','QR Code oficial validado','image'),field('merchant_city','Cidade do beneficiário para PIX'),field('suggested_amounts','Valores sugeridos separados por vírgula'),field('contribution_description','Descrição da contribuição','textarea'),
  ] },
  { table:'streams',label:'Transmissões',fields:[
    title,{...dateTime,required:false},description,{...youtube,required:true},{...field('visible','Publicar transmissão','boolean'),defaultValue:true},
  ] },
  { table:'gallery',label:'Álbuns',scope:'department',fields:[
    {...title,required:false},select('category','Categoria',['Cultos','Congressos','Eventos','Ação Social','Departamentos','Momentos especiais','Fotos da igreja']),
    field('album_date','Data','date'),description,image,department,publicField,rel('event_id','Evento','events','title'),
  ] },
  { table:'gallery_photos',label:'Fotos e vídeos dos álbuns',scope:'department',title:'caption',fields:[
    rel('gallery_id','Álbum','gallery','title',true),photo,field('caption','Legenda'),{...field('sort_order','Ordem de exibi\u00e7\u00e3o','number'),defaultValue:'0'},
  ] },
  { table:'verses',label:'Versículos',title:'reference',fields:[
    field('verse_date','Data','date',true),field('reference','Referência bíblica','text',true),field('body','Versículo','textarea',true),field('reflection','Reflexão','textarea'),
  ] },
  { table:'prayer_requests',label:'Pedidos de oração',title:'name',scope:'prayer',noCreate:true,fields:[field('reviewed','Pedido acompanhado','boolean')] },
  { table:'schedules',label:'Escalas',title:'assignment',scope:'department',fields:[
    mandatoryDepartment,person,rel('event_id','Culto ou evento','events','title'),field('assignment','Função','text',true),dateTime,field('description','Observações','textarea'),
  ] },
  { table:'notifications',label:'Notificações',fields:[
    title,{...description,required:true},department,rel('user_id','Integrante específico','profiles','full_name',false,{approved:true}),
    {...select('category','Categoria',['Cultos','Eventos','Avisos','Departamentos','Louvor','Ensaios','Escalas','Ação Social','Versículo do dia','Informações administrativas']),defaultValue:'Avisos'},
    field('related_path','Caminho no app (opcional)'),field('send_push','Enviar ao dispositivo se autorizado','boolean'),
  ] },
]

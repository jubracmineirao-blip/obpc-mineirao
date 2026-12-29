# OBPC Vila Mineirão

Veja o [relatório da atualização 2.0](ATUALIZACAO-2.0.md) para conhecer as mudanças, a validação e as dependências de produção.

Aplicativo instalável para a igreja O Brasil para Cristo, Vila Mineirão, Sorocaba. A área pública funciona sem conta. Cadastro, conteúdo editável, permissões, arquivos e painel de gestão usam Supabase.

## Desenvolvimento local

Use Node.js 22.12 ou superior e npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Se o PowerShell estiver configurado para bloquear scripts, use npm.cmd nos comandos npm. No PowerShell, use `Copy-Item .env.example .env.local`. O Vite informa a URL local. A área de entrada inclui o logotipo e a fachada oficiais. Os dados dinâmicos requerem o banco e exibem um estado de conexão indisponível enquanto as variáveis estiverem vazias.

| Variável | Onde obter |
| --- | --- |
| `VITE_SUPABASE_URL` | URL da API do projeto Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável da API do Supabase |
| `VITE_VAPID_PUBLIC_KEY` | Chave pública Web Push, opcional |

Use apenas a chave publicável no navegador. Mantenha chaves secretas, credenciais de SMTP e chaves privadas nas configurações do serviço responsável.

## Banco de dados

As migrations em `supabase/migrations` criam o esquema, as políticas RLS, os depósitos de arquivos, a fila de push e o conteúdo institucional inicial. A situação do cadastro fica em `profiles.status`. Os vínculos e funções de liderança ficam em `department_members`.

### Projeto local completo

Instale a CLI do Supabase e mantenha o Docker ativo. Execute na raiz do repositório.

```sh
npx supabase start
npx supabase status
```

Confira a URL, a chave publicável e o endereço da caixa de e-mails de teste exibidos pela CLI. Aponte o arquivo `.env.local` para a instância local e reinicie o Vite após mudar as variáveis. Use `npx supabase migration up` para aplicar migrations locais pendentes após a primeira inicialização.

### Projeto hospedado

Crie um projeto Supabase dedicado à igreja. Com a CLI autenticada, vincule o projeto e revise as migrations antes de enviá-las.

```sh
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```

No painel do Supabase, habilite cadastro por e-mail com confirmação e senha mínima de oito caracteres. Desative login anônimo e outros provedores que não serão usados. Configure SMTP para confirmação e recuperação em produção. Em **Authentication → URL Configuration**, defina o endereço principal da aplicação e adicione os redirecionamentos exatos de `/entrar` e `/nova-senha` para cada ambiente autorizado. Para desenvolvimento no Vite, normalmente são `http://localhost:5173/entrar` e `http://localhost:5173/nova-senha`.

A instância deve conceder acesso à Data API no schema `public`. As migrations já concedem operações aos papéis necessários e verificam o acesso por linha. Com a mesma sessão, um bloqueio no banco impede novas consultas restritas.

### Primeiro administrador

Cadastre a pessoa responsável pelo formulário do aplicativo e confirme o e-mail. No painel do Supabase, localize o UUID do mesmo usuário em **Authentication → Users**. Execute a consulta no SQL Editor como responsável pelo projeto, substituindo o UUID pelo valor que você verificou. A consulta deve retornar exatamente uma linha, com o nome e o e-mail esperados.

```sql
update public.profiles p
set role = 'admin', status = 'approved'
from auth.users u
where p.id = u.id
  and u.email_confirmed_at is not null
  and u.id = 'UUID-CONFERIDO-EM-AUTHENTICATION'
returning p.id, p.full_name, p.email;
```

O administrador poderá aprovar outros cadastros pelo painel. Conforme necessário, mantenha um segundo administrador aprovado para continuidade. Mudanças de e-mail de login são realizadas pelo fluxo do Supabase Auth. O e-mail exibido no cadastro é sincronizado pelo banco após a mudança.

## Gestão de conteúdo

Abra **Painel de gestão** com a conta aprovada.

- **Integrantes e vínculos** permitem aprovar, recusar, bloquear, alterar os dados do cadastro e vincular pessoas a vários departamentos. Líder e vice-líder são atribuídos por vínculo. Os nomes publicados a visitantes podem ser editados no cadastro do departamento.
- **Eventos, avisos, álbuns e escalas** permitem organizar conteúdo por departamento. Quando um registro admite público de visitantes, use a opção de visibilidade pública deliberadamente. Líderes autorizados podem editar e excluir conteúdo do seu departamento. Vices podem cadastrar e editar os itens do departamento.
- **Central do Louvor** usa o departamento marcado para essa finalidade. Cadastre músicas e ensaios primeiro e depois relacione as músicas no **Repertório dos ensaios**. A reprodução usa YouTube e Spotify. A disponibilidade de Picture-in-Picture depende do player e do dispositivo.
- **Ação Social e contribuições** têm histórico, campanhas e dois destinos Pix independentes no painel. Confira recebedor, chave, finalidade e QR Code com a igreja antes de publicar. O aplicativo apresenta as informações e permite copiar a chave para o aplicativo bancário.
- **Pedidos de oração** podem ser enviados por integrantes aprovados, com nome opcional. O banco não grava um vínculo com a conta que fez o envio. A leitura é permitida a administradores aprovados e a integrantes com a permissão explícita.
- **Cultos ao Vivo** recebem links de vídeos ou transmissões no YouTube. **Versículos** são selecionados pela data em Sorocaba e podem ser compartilhados. Cadastre a referência e o texto com a tradução que a igreja tem autorização para usar.

### Armazenamento

O painel aceita imagens JPG, PNG, WebP e AVIF de até 5 MB e PDFs de até 5 MB. As imagens institucionais e os QR Codes ficam no depósito público `church-images`. As fotos enviadas no formulário **Fotos dos álbuns** ficam em `church-gallery` e respeitam a visibilidade do álbum. A exibição usa URLs assinadas com duração de dois minutos. Documentos em `church-documents` são privados e podem ser baixados pelo painel por administradores.

Para fotos com acesso restrito, envie o arquivo pelo formulário do álbum. Colar um link público continua deixando o arquivo disponível na origem. Confirme a autorização para uso de imagem antes de publicar, principalmente para fotos de menores de idade.

## Notificações

A caixa de notificações funciona com o banco configurado. O administrador pode direcionar um comunicado a todos os integrantes aprovados, a um departamento ou a integrantes selecionados. Os avisos também podem gerar uma notificação para o público autorizado na data de publicação.

Para enviar ao dispositivo, configure Web Push com VAPID. Gere um par de chaves, por exemplo com `npx web-push generate-vapid-keys`. Informe a chave pública em `VITE_VAPID_PUBLIC_KEY`. Em Supabase Edge Functions, cadastre os seguintes segredos:

| Nome | Valor |
| --- | --- |
| `OBPC_VAPID_PUBLIC_KEY` | Mesma chave pública usada pelo aplicativo |
| `OBPC_VAPID_PRIVATE_KEY` | Chave privada VAPID |
| `OBPC_VAPID_SUBJECT` | Contato operacional no formato `mailto:...` |
| `OBPC_PUSH_DISPATCH_SECRET` | Token aleatório exclusivo do agendador |

Publique a função a partir da raiz do projeto Supabase.

```sh
npx supabase functions deploy dispatch-obpc-push --no-verify-jwt
```

Configure um agendador para enviar um `POST` a `https://SEU_PROJECT_REF.supabase.co/functions/v1/dispatch-obpc-push` a cada minuto, com o cabeçalho `Authorization: Bearer <token do agendador>`. Se usar Supabase Cron com pg_net, armazene o token no Vault e leia-o na execução do job. A função valida esse token e usa as credenciais do servidor disponíveis no Supabase. O conteúdo da notificação no dispositivo é genérico. A mensagem detalhada só é apresentada depois da verificação de acesso na área do integrante.

Em um navegador compatível, entre como integrante e use **Notificações → Ativar notificações**. No iPhone, instale o aplicativo na tela de início para verificar a disponibilidade de Web Push nesse contexto.

## Publicação na Vercel

1. Envie o código a um repositório GitHub.
2. Importe o repositório na Vercel com a configuração Vite. O comando é `npm run build` e a saída fica em `dist`.
3. Cadastre as variáveis públicas para cada ambiente e publique.
4. Atualize as URLs permitidas no Supabase Auth com a URL HTTPS da implantação.
5. Confirme cadastro, e-mail, aprovação, recuperação, telas restritas, upload, notificações e instalação no endereço final.

O `vercel.json` preserva os arquivos estáticos do PWA e encaminha as rotas do navegador ao React.

## Instalação como aplicativo

Abra o endereço HTTPS pelo navegador. No Android ou no computador, utilize a opção **Instalar aplicativo** quando disponível. No iPhone, abra o menu **Compartilhar** do Safari e selecione **Adicionar à Tela de Início**. Quando a internet estiver indisponível, o PWA mostra uma página de reconexão. Conteúdo privado, autenticação e formulários requerem conexão.

## APK Android pelo GitHub Actions

O workflow **Build Android APK** gera um APK de depuração e o disponibiliza por 14 dias como artefato da execução. Antes da primeira execução, em **Settings → Secrets and variables → Actions**, cadastre `VITE_SUPABASE_URL` como variável do repositório e `VITE_SUPABASE_PUBLISHABLE_KEY` como segredo. `VITE_VAPID_PUBLIC_KEY` é opcional e pode ser cadastrado como variável. A chave `service_role` nunca deve ser usada nesse build.

Depois, abra **Actions → Build Android APK → Run workflow**. Quando a execução terminar com sucesso, abra a execução e baixe `obpc-vila-mineirao-apk` em **Artifacts**. Esse APK instala para testes; publicação na Play Store requer uma versão assinada com a chave de publicação da igreja.

## Verificação

```sh
npm test
npm run build
node tests/browser.mjs
npm audit
node --env-file=.env.local tests/hosted.mjs
```

As imagens públicas do gerenciador podem ser vinculadas a um formulário pela opção **Copiar referência**. A referência funciona com o endereço de armazenamento do ambiente atual.

Os testes automatizados aplicam as migrations em Postgres embutido com os contratos mínimos de Auth e Storage do Supabase. Eles verificam cadastro pendente, acesso de visitante, aprovação, bloqueio, escopo da liderança, vinculações, escalas, oração, mídia privada, Pix e a fila de notificações. O teste de navegador usa Microsoft Edge. Em outros ambientes, defina `OBPC_CHROMIUM_PATH` para o executável do Chromium. Ele verifica a navegação e o PWA em telas de 320, 390 e 1365 pixels.

Para homologação, use contas de teste com os papéis de administrador, líder, vice-líder e integrante. Confirme o envio real dos e-mails, a troca de senha pelo link, o armazenamento no projeto hospedado e o recebimento de push em dispositivos compatíveis. Revise os resultados do Supabase Database Advisors com o projeto conectado.

## Fonte institucional

O [site oficial da OBPC Vila Mineirão](https://sites.google.com/view/obpc-vila-mineirao/obpc-vila-mineir%C3%A3o) é a fonte dos dados institucionais iniciais, do logotipo e da fotografia da fachada. O texto das páginas da Ação Social distingue registros mensais de campanhas anunciadas. História, missão, visão, dados Pix e demais informações sem preenchimento inicial podem ser publicados pela igreja no painel.

import { createClient } from 'npm:@supabase/supabase-js@2.95.3'

type Action = 'register' | 'login'
type Alias = { user_id: string; auth_email: string }

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
}

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: corsHeaders })
const normalizeName = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR')
const digest = async (value: string) => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function signIn(url: string, publicKey: string, email: string, password: string) {
  const result = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publicKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!result.ok) return null
  return await result.json() as { access_token: string; refresh_token: string; user: { id: string } }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return response({ error: 'MÃ©todo nÃ£o permitido.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const publicKey = request.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  if (!url || !serviceKey || !publicKey) return response({ error: 'A autenticaÃ§Ã£o ainda nÃ£o estÃ¡ configurada no servidor.' }, 503)

  let body: { action?: Action; full_name?: string; password?: string; birth_date?: string }
  let avatar: File | null = null
  try {
    if ((request.headers.get('content-type') || '').includes('multipart/form-data')) {
      const form = await request.formData()
      body = { action: String(form.get('action') || '') as Action, full_name: String(form.get('full_name') || ''), password: String(form.get('password') || ''), birth_date: String(form.get('birth_date') || '') }
      const candidate = form.get('avatar')
      if (candidate instanceof File) avatar = candidate
    } else body = await request.json()
  } catch { return response({ error: 'Confira os campos e tente novamente.' }, 400) }
  const action = body.action
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim().replace(/\s+/g, ' ') : ''
  const normalizedName = normalizeName(fullName)
  const password = typeof body.password === 'string' ? body.password : ''
  if ((action !== 'register' && action !== 'login') || fullName.length < 3 || fullName.length > 140 || password.length < 8 || password.length > 72) {
    return response({ error: 'Informe o nome completo e uma senha de 8 a 72 caracteres.' }, 400)
  }
  const birthDate = typeof body.birth_date === 'string' ? body.birth_date : ''
  if (action === 'register') {
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
    const date = new Date(`${birthDate}T12:00:00-03:00`)
    const allowedTypes: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== birthDate || birthDate < '1900-01-01' || birthDate > today) return response({ error: 'Informe uma data de nascimento válida.' }, 400)
    if (!avatar || !allowedTypes[avatar.type] || avatar.size < 1 || avatar.size > 5 * 1024 * 1024) return response({ error: 'Anexe uma foto JPG, PNG, WebP ou AVIF de até 5 MB.' }, 400)
  }

  const clientIp = (request.headers.get('x-forwarded-for') || request.headers.get('cf-connecting-ip') || 'unknown').split(',')[0].trim()
  const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const ipBucket = await digest(`ip:${clientIp}`)
  const nameBucket = await digest(`name:${normalizedName}`)
  const [ipLimit, nameLimit] = await Promise.all([
    service.rpc('consume_member_auth_limit', { p_bucket: ipBucket, p_max_attempts: 100, p_window_seconds: 3600 }),
    service.rpc('consume_member_auth_limit', { p_bucket: nameBucket, p_max_attempts: 12, p_window_seconds: 900 }),
  ])
  if (ipLimit.error || nameLimit.error) return response({ error: 'NÃ£o foi possÃ­vel iniciar a autenticaÃ§Ã£o. Tente novamente em instantes.' }, 503)
  if (ipLimit.data !== true || nameLimit.data !== true) return response({ error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }, 429)

  if (action === 'register') {
    const { data: existing, error: existingError } = await service
      .from('member_login_aliases')
      .select('auth_email')
      .eq('normalized_name', normalizedName)
      .limit(10)
    if (existingError) return response({ error: 'NÃ£o foi possÃ­vel consultar o cadastro. Tente novamente.' }, 503)
    for (const alias of (existing ?? []) as Array<{ auth_email: string }>) {
      if (await signIn(url, publicKey, alias.auth_email, password)) {
        return response({ error: 'Esse nome e senha jÃ¡ tÃªm uma solicitaÃ§Ã£o. Entre com esses dados.' }, 409)
      }
    }

    const userId = crypto.randomUUID()
    const authEmail = `${userId}@members.obpc.invalid`
    const { data, error } = await service.auth.admin.createUser({
      email: authEmail,
      password,
      email_confirm: true,
      app_metadata: { obpc_auth_method: 'member_name_password' },
      user_metadata: { full_name: fullName, birth_date: birthDate },
    })
    if (error || !data.user) {
      console.error('member-auth create user failed', { code: error?.code, status: error?.status, message: error?.message })
      return response({ error: 'NÃ£o foi possÃ­vel criar a solicitaÃ§Ã£o. Se vocÃª jÃ¡ se cadastrou, tente entrar com seu nome e senha.' }, 503)
    }

    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' } as Record<string, string>)[avatar!.type]
    const avatarPath = `${data.user.id}/${crypto.randomUUID()}.${extension}`
    const uploaded = await service.storage.from('church-avatars').upload(avatarPath, avatar!, { contentType: avatar!.type, cacheControl: '0', upsert: false })
    if (uploaded.error) {
      await service.auth.admin.deleteUser(data.user.id)
      console.error('member-auth avatar upload failed', { message: uploaded.error.message })
      return response({ error: 'Não foi possível salvar sua foto. Confira o arquivo e tente novamente.' }, 503)
    }

    const { error: profileError } = await service.from('profiles').update({ email: null, avatar_path: avatarPath }).eq('id', data.user.id)
    if (profileError) {
      await service.storage.from('church-avatars').remove([avatarPath])
      await service.auth.admin.deleteUser(data.user.id)
      return response({ error: 'NÃ£o foi possÃ­vel salvar a solicitaÃ§Ã£o. Tente novamente.' }, 503)
    }

    const { error: aliasError } = await service.from('member_login_aliases').insert({
      user_id: data.user.id,
      normalized_name: normalizedName,
      auth_email: authEmail,
    })
    if (aliasError) {
      await service.storage.from('church-avatars').remove([avatarPath])
      await service.auth.admin.deleteUser(data.user.id)
      return response({ error: 'NÃ£o foi possÃ­vel salvar a solicitaÃ§Ã£o. Tente novamente.' }, 503)
    }

    const session = await signIn(url, publicKey, authEmail, password)
    if (!session) {
      await service.storage.from('church-avatars').remove([avatarPath])
      await service.auth.admin.deleteUser(data.user.id)
      return response({ error: 'NÃ£o foi possÃ­vel iniciar o acesso. Tente novamente.' }, 503)
    }
    return response({ access_token: session.access_token, refresh_token: session.refresh_token })
  }

  const { data: aliases, error: lookupError } = await service
    .from('member_login_aliases')
    .select('user_id,auth_email')
    .eq('normalized_name', normalizedName)
    .limit(10)
  if (lookupError) return response({ error: 'NÃ£o foi possÃ­vel consultar o cadastro. Tente novamente.' }, 503)

  for (const alias of (aliases ?? []) as Alias[]) {
    const session = await signIn(url, publicKey, alias.auth_email, password)
    if (!session) continue
    const { data: profile, error: profileError } = await service.from('profiles').select('status').eq('id', alias.user_id).maybeSingle()
    if (profileError) return response({ error: 'NÃ£o foi possÃ­vel verificar a aprovaÃ§Ã£o. Tente novamente.' }, 503)
    if (!profile || !['pending', 'approved'].includes(profile.status)) return response({ error: 'Esse acesso estÃ¡ indisponÃ­vel. Procure a gestÃ£o da igreja.' }, 403)
    return response({ access_token: session.access_token, refresh_token: session.refresh_token })
  }
  return response({ error: 'Nome ou senha incorretos. Confira os dados e tente novamente.' }, 401)
})


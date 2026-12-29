import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
function connect() {
  if (!url || !key) return null
  try { return createClient(url, key) }
  catch { return null }
}
export const supabase = connect()

export function database() {
  if (!supabase) throw new Error('A conexão com o aplicativo ainda não foi configurada.')
  return supabase
}

export function errorMessage(error: unknown) {
  if (typeof error === 'object' && error && 'message' in error) {
    const translations: Record<string, string> = {
      'Invalid login credentials': 'E-mail ou senha incorretos.',
      'Email not confirmed': 'Confirme seu e-mail antes de entrar.',
      'Failed to fetch': 'Não foi possível se conectar. Verifique sua internet e tente novamente.',
      'A conexão com o aplicativo ainda não foi configurada.': 'A conexão com o aplicativo ainda não foi configurada.',
    }
    const code = 'code' in error ? String(error.code) : ''
    if (code === 'PGRST202') return 'A fun\u00e7\u00e3o de exclus\u00e3o ainda n\u00e3o foi instalada no Supabase. Execute a migra\u00e7\u00e3o de exclus\u00e3o de contas e tente novamente.'
    if (code === 'P0002') return 'A conta selecionada n\u00e3o foi encontrada.'
    const known: Record<string,string> = { '42501':'Seu perfil não tem permissão para esta operação.', '23503':'O registro está vinculado a outro conteúdo. Confira os vínculos antes de continuar.', '23505':'Já existe um registro com esses dados.', '23502':'Preencha todos os campos obrigatórios.', '23514':'Um dos campos está fora dos valores permitidos.', 'PGRST204':'O banco precisa ser atualizado para esta versão do aplicativo.', '42883':'Uma função necessária ainda não está disponível no banco.' }
    if (known[code]) return known[code]
    const translated = translations[String(error.message)]
    if (translated) return translated
  }
  return 'Não foi possível concluir. Verifique os dados e tente novamente.'
}

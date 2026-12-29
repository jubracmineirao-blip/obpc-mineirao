import { value, type Row } from './data'

const siteLogos: Record<string,string> = {
  'Ação Social': '/icons/departamentos/acao-social.png',
  'JUBRAC': '/icons/departamentos/jubrac.jpg',
  'Louvor': '/icons/departamentos/louvor.png',
  'MENIBRAC': '/icons/departamentos/menibrac.png',
  'Mídia': '/icons/departamentos/midia.png',
  'Tocando Para Cristo': '/icons/departamentos/tocando-para-cristo.png',
  'UFEBRAC': '/icons/departamentos/ufebrac.png',
  'UMASBRAC': '/icons/departamentos/umasbrac.png',
}

export function departmentImage(row?: Row) {
  const title = value(row,'title')
  const key = title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase()
  const originalLogo = key.includes('intercess') ? '/icons/acervo/10-0.png' : key === 'cultonolar' ? '/icons/acervo/11-0.png' : ''
  return value(row,'image_url') || siteLogos[title] || originalLogo
}

export function departmentName(row?: Row) {
  return row?.is_social ? 'Ação Social Vila Mineirão' : value(row,'title') || 'Departamento'
}

export function departmentAlbumName(row?: Row) {
  const name = departmentName(row)
  const normalized = name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const feminineNames = ['acao social','intercessao','jubrac','midia','menibrac','ufebrac','umasbrac']
  const article = feminineNames.some((prefix) => normalized.startsWith(prefix)) ? 'da' : 'do'
  return '\u00c1lbum ' + article + ' ' + name
}
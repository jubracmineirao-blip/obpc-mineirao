const publicTables = new Set(['church_settings','service_times','pastors','events'])
const prefix = 'obpc-public-v2:'

export function publicCacheKey(table: string, query: string) {
  return publicTables.has(table) ? prefix + table + ':' + query : ''
}

export function readPublicCache(key: string) {
  if (!key) return null
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as { data: unknown[]; savedAt: string } : null
  } catch { return null }
}

export function writePublicCache(key: string, data: unknown[]) {
  if (!key) return
  try {
    const keys = Object.keys(localStorage).filter((item) => item.startsWith(prefix))
    if (!keys.includes(key) && keys.length >= 24) localStorage.removeItem(keys[0])
    localStorage.setItem(key,JSON.stringify({ data, savedAt:new Date().toISOString() }))
  } catch { /* Browsers can deny or limit local storage. */ }
}

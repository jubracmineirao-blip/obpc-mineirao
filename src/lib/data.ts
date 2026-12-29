import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { database, errorMessage } from './supabase'
import { publicCacheKey, readPublicCache, writePublicCache } from './public-cache'

export type Row = { id: string } & Record<string, unknown>
export type Query = {
  or?: string; poll?: boolean; order?: string; ascending?: boolean; relatedOrder?: string; relatedThenOrder?: string; thenOrder?: string; limit?: number; eq?: [string, string | boolean]
  gte?: [string, string]; lte?: [string, string]; select?: string; firstRelated?: string; cachePublic?: boolean
}

export function value(row: Row | undefined, field: string) {
  const entry = row?.[field]
  return typeof entry === 'string' || typeof entry === 'number' ? String(entry) : ''
}

export function notifyContentChange(table: string) {
  window.dispatchEvent(new CustomEvent('obpc:content-changed',{ detail:table }))
}

export function useRows(table: string, options: Query = {}) {
  const auth = useAuth()
  const identity = auth.session?.user.id
  const key = JSON.stringify(options)
  const local = options.cachePublic && !identity && !auth.loading ? publicCacheKey(table,key) : ''
  const [state, setState] = useState<{ key: string; data: Row[]; error: string; savedAt?: string }>()
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision((number) => number + 1), [])
  const scope = JSON.stringify([table, identity, key, local])
  useEffect(() => {
    const changed = (event: Event) => {
      const updated = (event as CustomEvent<string>).detail
      if (updated === table || key.includes(updated + '(')) refresh()
    }
    const timer=options.poll ? window.setInterval(()=>{if(!document.hidden && navigator.onLine) refresh()},15000):undefined
    window.addEventListener('online',refresh)
    window.addEventListener('focus',refresh)
    window.addEventListener('obpc:content-changed',changed)
    return () => {
      if(timer) window.clearInterval(timer)
      window.removeEventListener('online',refresh)
      window.removeEventListener('focus',refresh)
      window.removeEventListener('obpc:content-changed',changed)
    }
  },[refresh,table,key])
  useEffect(() => {
    let active = true
    async function load() {
      if (!table) return
      try {
        const config = JSON.parse(key) as Query
        let query = database().from(table).select(config.select ?? '*')
        if (local && table === 'events') query = query.eq('is_public',true)
        if (config.or) query = query.or(config.or)
        if (config.eq) query = query.eq(...config.eq)
        if (config.gte) query = query.gte(...config.gte)
        if (config.lte) query = query.lte(...config.lte)
        query = query.order(config.order ?? 'created_at', { ascending: config.ascending ?? false, nullsFirst: false })
        if (config.thenOrder) query = query.order(config.thenOrder,{ascending:config.ascending ?? false,nullsFirst:false})
        if (config.limit) query = query.limit(config.limit)
        if (config.firstRelated) {
          query = query.order('created_at',{ascending:true,referencedTable:config.firstRelated})
            .limit(1,{referencedTable:config.firstRelated})
        }
        if (config.relatedOrder) query = query.order(config.relatedOrder,{ascending:true,referencedTable:'gallery_photos'})
        if (config.relatedThenOrder) query = query.order(config.relatedThenOrder,{ascending:true,referencedTable:'gallery_photos'})
        const { data, error } = await query
        if (error) throw error
        if (active) {
          if (local) writePublicCache(local,data ?? [])
          setState({ key: scope, data: (data ?? []) as unknown as Row[], error: '' })
        }
      } catch (error) {
        const cached = readPublicCache(local)
        if (active) setState({ key: scope, data: (cached?.data ?? []) as Row[], error: cached ? '' : errorMessage(error), savedAt: cached?.savedAt })
      }
    }
    void load()
    return () => { active = false }
  }, [table, key, local, scope, revision])
  const current = state?.key === scope ? state : undefined
  return { rows: current?.data ?? [], error: current?.error ?? '', savedAt: current?.savedAt, loading: Boolean(table && !current), refresh }
}

export type Rows = ReturnType<typeof useRows>

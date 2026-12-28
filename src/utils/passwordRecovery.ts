import type { LocationQuery, RouteLocationNormalizedLoaded } from 'vue-router'

const STORAGE_KEY = 'wristo:password-recovery'
const MAX_FLOWS = 4
const validFlowId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const storageKey = (flowId: string) => STORAGE_KEY + ':' + flowId
const LOGIN_KEYS = ['client', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'next', 'force_login']

export function recoveryRoute(route: RouteLocationNormalizedLoaded, path: string, query: LocationQuery) {
  const locale = route.params.lang
  return { path: typeof locale === 'string' ? `/${locale}${path}` : path, query }
}

export function recoveryLoginQuery(query: LocationQuery): LocationQuery {
  return Object.fromEntries(LOGIN_KEYS.flatMap(key =>
    typeof query[key] === 'string' ? [[key, query[key]]] : [],
  ))
}

export function forgotPasswordRoute(route: RouteLocationNormalizedLoaded) {
  return recoveryRoute(route, '/forgot-password', recoveryLoginQuery(route.query))
}

function storedFlow(key: string) {
  try {
    const item = JSON.parse(localStorage.getItem(key) || 'null')
    if (!validFlowId(item?.flowId) || typeof item.expiresAt !== 'number' || item.expiresAt <= Date.now()) return
    if (key !== STORAGE_KEY && key !== storageKey(item.flowId)) return
    return {
      flowId: item.flowId,
      expiresAt: item.expiresAt,
      locale: typeof item.locale === 'string' ? item.locale : undefined,
      query: recoveryLoginQuery(item.query || {}),
    }
  } catch {
    return
  }
}

// Each tab writes its own key. Include links issued before the move from a single key.
function pruneFlows(current: string) {
  const previous: { key: string; expiresAt: number }[] = []
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i)
    if (!key || (key !== STORAGE_KEY && !key.startsWith(STORAGE_KEY + ':'))) continue
    const saved = storedFlow(key)
    if (!saved || saved.flowId === current) localStorage.removeItem(key)
    else previous.push({ key, expiresAt: saved.expiresAt })
  }
  previous.sort((a, b) => b.expiresAt - a.expiresAt)
  for (const entry of previous.slice(MAX_FLOWS - 1)) localStorage.removeItem(entry.key)
}

export function saveRecoveryContext(flowId: string, route: RouteLocationNormalizedLoaded) {
  if (!validFlowId(flowId)) return
  try {
    pruneFlows(flowId)
    localStorage.setItem(storageKey(flowId), JSON.stringify({
      flowId,
      locale: route.params.lang,
      query: recoveryLoginQuery(route.query),
      expiresAt: Date.now() + 30 * 60_000,
    }))
  } catch {
    // Storage can be unavailable in private browsers.
  }
}

export function recoveryContext(flowId: unknown): { locale?: string; query: LocationQuery } {
  if (validFlowId(flowId)) {
    const saved = storedFlow(storageKey(flowId)) ?? storedFlow(STORAGE_KEY)
    if (saved?.flowId === flowId) return { locale: saved.locale, query: saved.query }
  }
  return { query: {} }
}

export function clearRecoveryContext(flowId: unknown) {
  if (!validFlowId(flowId)) return
  try {
    localStorage.removeItem(storageKey(flowId))
    if (storedFlow(STORAGE_KEY)?.flowId === flowId) localStorage.removeItem(STORAGE_KEY)
  } catch {
    // A completed reset can still return to sign in without storage.
  }
}

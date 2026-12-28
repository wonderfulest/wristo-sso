export type CnClientId = 'cn' | 'studio' | 'dashboard'
export interface CnLoginContext {
  clientId?: CnClientId
  redirectUri: string
  state: string
  codeChallenge: string
}
export function parseCnLogin(query: Record<string, unknown>): CnLoginContext {
  const invalid = '登录链接已失效，请返回中国站重新登录。'
  if (typeof query.client !== 'string' || typeof query.redirect_uri !== 'string' ||
      typeof query.state !== 'string' || typeof query.code_challenge !== 'string') {
    throw new Error(invalid)
  }
  const studio = query.client === 'studio'
  const dashboard = query.client === 'dashboard'
  const redirectUri = query.redirect_uri
  let url: URL
  try {
    url = new URL(redirectUri)
  } catch {
    throw new Error(invalid)
  }
  const local =
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    url.protocol === 'http:' &&
    (dashboard ? ['3009'] : studio ? ['3004', '5190'] : ['3008']).includes(url.port)
  const production =
    (dashboard ? ['dashboard.wristo.cn'] : studio ? ['studio.wristo.io', 'studio.wristo.cn'] : ['wristo.cn', 'www.wristo.cn']).includes(url.hostname) &&
    url.protocol === 'https:' &&
    !url.port
  if (
    (!local && !production) ||
    url.pathname !== '/auth/callback' ||
    url.search ||
    url.hash ||
    url.username ||
    url.password ||
    !['cn', 'studio', 'dashboard'].includes(query.client) ||
    !/^[a-f0-9]{64}$/.test(query.state) ||
    !/^[A-Za-z0-9_-]{43}$/.test(query.code_challenge) ||
    query.code_challenge_method !== 'S256'
  ) {
    throw new Error(invalid)
  }
  return {
    clientId: dashboard ? 'dashboard' : studio ? 'studio' : 'cn',
    redirectUri,
    state: query.state,
    codeChallenge: query.code_challenge,
  }
}
export function randomVerifier() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
export async function challenge(verifier: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  )
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}
export function finishCnLogin(context: CnLoginContext, code: string) {
  const target = new URL(context.redirectUri)
  target.searchParams.set('code', code)
  target.searchParams.set('state', context.state)
  window.location.replace(target.toString())
}

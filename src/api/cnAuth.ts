import axios from 'axios'
import { translateApiMessage } from '@/i18n'
import type { CnLoginContext, CnClientId } from '@/utils/cnLogin'

// A dedicated client avoids attaching stale international-site bearer tokens.
const http = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15000,
  headers: { 'X-Lang': 'zh' },
})
function message(value: unknown) {
  return typeof value === 'string' && /[\u4e00-\u9fff]/.test(value)
    ? value
    : translateApiMessage(value)
}
export async function cnRequest<T>(
  path: string,
  body?: unknown,
  token?: string,
  registrationSource?: CnClientId,
): Promise<T> {
  try {
    const response = await http.request({
      url: path,
      method: body === undefined ? 'GET' : 'POST',
      data: body,
      headers: registrationSource
        ? { 'X-Registration-Source': registrationSource, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
        : token ? { Authorization: `Bearer ${token}` } : undefined,
    })
    const result = response.data
    if (!result || typeof result !== 'object') throw new Error('服务响应异常，请稍后重试。')
    if (result.code !== 0 && result.code !== 200)
      throw new Error(message(result.msg))
    if (path === '/sso/login' && (typeof result.data !== 'string' || !result.data.trim())) {
      throw new Error('登录失败，请重试。')
    }
    // Foreground authentication completions also cover cookie-only social SSO.
    const authenticated = path === '/sso/login' ||
      (/^\/auth\/(wechat|xiaohongshu)\/redeem$/.test(path) && result.data?.requiresEmail === false)
    if (authenticated && document.visibilityState === 'visible') {
      try {
        await http.post('/user-activity', { platform: 'sso' }, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined, timeout: 3000,
        })
      } catch { /* A telemetry failure must never prevent the login redirect. */ }
    }
    return result.data as T
  } catch (error) {
    if (axios.isAxiosError(error))
      throw new Error(
        error.response?.data?.msg
          ? message(error.response.data.msg)
          : '连接失败，请稍后重试',
      )
    throw error
  }
}
export async function emailSignIn(
  context: CnLoginContext,
  email: string,
  code: string,
  signal?: AbortSignal,
) {
  const login = await cnRequest<{ token: string }>('/auth/email/verify-code', {
    email,
    code,
  }, undefined, context.clientId || 'cn')
  return authorizeEmailSession(context, login?.token, signal)
}
export async function passwordSignIn(context: CnLoginContext, email: string, password: string, signal?: AbortSignal) {
  const login = await cnRequest<{ token: string }>('/public/auth/login/email', { email, password })
  return authorizeEmailSession(context, login?.token, signal)
}
function authorizeEmailSession(context: CnLoginContext, token: string, signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('登录已取消。')
  if (!token || typeof token !== 'string' || !token.trim()) throw new Error('登录失败，请重试。')
  return cnRequest<string>(
    '/sso/login',
    {
      clientId: context.clientId || 'cn',
      redirectUri: context.redirectUri,
      codeChallenge: context.codeChallenge,
    },
    token,
  )
}
export interface SocialSignInResult {
  requiresEmail: boolean
  code: string
  redirectUri: string
  state: string
}

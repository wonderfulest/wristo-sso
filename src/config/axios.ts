import axios from 'axios'
import { registrationSource } from '@/utils/ssoClient'
import { changeEmailCodeError } from '@/utils/emailAddress'
import { ElMessage } from 'element-plus'
import { BizErrorCode } from '@/constant/errorCode'
import type { ApiResponse } from '@/types/api'
import { redirectToAuthPage } from '@/utils/authRedirect'
import { translateApiMessage, translateMessage } from '@/i18n'

const instance = axios.create({
  baseURL: '/api', // 走 vite 代理
  withCredentials: true,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json'
  }
})

// 请求拦截器
instance.interceptors.request.use(config => {
  config.headers['X-Registration-Source'] = registrationSource(window.location.search)
  const anonymous = config.url?.startsWith('/public/auth/') ||
    ['/auth/email/send-code', '/auth/email/verify-code', '/auth/apple/login', '/auth/google/login', '/auth/google/callback'].includes(config.url || '')
  // Automatic SSO uses the shared HttpOnly cookie. Manual login supplies its own fresh bearer.
  const cookieSession = config.url === '/sso/session' || config.url === '/sso/login'
  const token = anonymous || cookieSession ? null : localStorage.getItem('token')
  if (token && !config.headers.has('Authorization')) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

function handleAuthFailure(status: number, sent: unknown, message?: string) {
  const current = localStorage.getItem('token')
  if (sent && sent !== (current ? `Bearer ${current}` : undefined)) return
  if (status === 401 && sent) {
    ElMessage.error(translateMessage('error.sessionExpired'))
    redirectToAuthPage()
  } else {
    ElMessage.error(translateApiMessage(message, status === 403 ? 'error.forbidden' : 'auth.loginFailed'))
  }
}

// 响应拦截器
instance.interceptors.response.use(
  (response) => {
    const res: ApiResponse<any> = response.data
    if (res.code === BizErrorCode.SUCCESS) {
      return response.data // 返回原始 response
    } else if (['/users/change-email', '/users/reset-password'].includes(response.config.url || '') && changeEmailCodeError(res)) {
      return Promise.reject(res)
    } else if (res.code === 401 || res.code === 403) {
      handleAuthFailure(res.code, response.config.headers.Authorization, res.msg)
      return Promise.reject(res)
    } else {
      ElMessage.error(translateApiMessage(response.data.msg))
      return Promise.reject(response.data)
    }
  },
  error => {
    if (axios.isCancel(error)) return Promise.reject(error)
    const status = error.response?.status
    if (status === 401 || status === 403) {
      handleAuthFailure(status, error.config?.headers?.Authorization, error.response?.data?.msg)
    } else {
      ElMessage.error(translateMessage('error.network'))
    }
    return Promise.reject(error)
  }
)

export default instance

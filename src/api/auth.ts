import { isChinaSso } from '@/config/region'
import instance from '@/config/axios'
import type { ApiResponse, LoginVO, EmailSendCodeDTO, EmailVerifyCodeDTO, GoogleLoginDTO } from '@/types/api'

export interface SsoSessionData {
  authenticated: boolean
  userId?: number
}

export const getSsoSession = (): Promise<ApiResponse<SsoSessionData>> => {
  return instance.get('/sso/session')
}

// SSO 登录下发 code
export const ssoLogin = (clientId: string, redirectUri: string, token?: string, codeChallenge?: string): Promise<ApiResponse<string>> => {
  const config = token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : undefined
  return instance.post('/sso/login', { clientId, redirectUri, codeChallenge }, config)
}

export interface LoginByEmailDTO {
  email: string
  password: string
}

export const loginByEmail = (dto: LoginByEmailDTO): Promise<ApiResponse<LoginVO>> => {
  return instance.post('/public/auth/login/email', dto)
}

export const sendEmailCode = (dto: EmailSendCodeDTO): Promise<ApiResponse<boolean>> => {
  return instance.post('/auth/email/send-code', dto)
}

export const verifyEmailCode = (dto: EmailVerifyCodeDTO): Promise<ApiResponse<LoginVO>> => {
  return instance.post('/auth/email/verify-code', dto)
}

export const googleLogin = (dto: GoogleLoginDTO): Promise<ApiResponse<LoginVO>> => {
  return instance.post('/auth/google/login', dto)
}

export const googleOAuthCodeLogin = (code: string, redirectUri: string): Promise<ApiResponse<LoginVO>> => {
  return instance.get('/auth/google/callback', { params: { code, redirectUri } })
}

export const logout = async (token: string): Promise<ApiResponse<string>> => {
  return instance.post('/auth/logout', undefined, { headers: { Authorization: token ? `Bearer ${token}` : null } })
}

export interface ChangeEmailByCodeDTO {
  newEmail: string
  code: string
}

export const changeEmailByCode = (dto: ChangeEmailByCodeDTO, token: string): Promise<ApiResponse<boolean>> => {
  return instance.post('/users/change-email', dto, { headers: { Authorization: `Bearer ${token}` } })
}

export interface ResetPasswordByCodeDTO {
  email: string
  code: string
  newPassword: string
}

export const resetPasswordByCode = (dto: ResetPasswordByCodeDTO, token: string): Promise<ApiResponse<boolean>> => {
  return instance.post('/users/reset-password', dto, { headers: { Authorization: `Bearer ${token}` } })
}

// Legacy password reset flow (kept for compatibility with existing pages)
export const requestResetPassword = (email: string, flowId: string): Promise<ApiResponse<boolean>> => {
  return instance.post('/public/auth/reset-password/request', { email, chinaSso: isChinaSso, flowId })
}

export const verifyResetToken = (token: string): Promise<ApiResponse<boolean>> => {
  return instance.get('/public/auth/reset-password/validate', { params: { token } })
}

export const resetPassword = (token: string, newPassword: string): Promise<ApiResponse<boolean>> => {
  return instance.post('/public/auth/reset-password/submit', { token, newPassword })
}

export interface AppleLoginDTO {
  identityToken: string
  nonce: string
}

export const appleLogin = (dto: AppleLoginDTO): Promise<ApiResponse<LoginVO>> => {
  return instance.post('/auth/apple/login', dto)
}

import { defineStore } from 'pinia'
import { logout as logoutApi } from '@/api/auth'
import type { UserInfo, LoginVO } from '@/types/api'

function readSession() {
  const token = localStorage.getItem('token') || ''
  let userInfo: UserInfo | null = null
  try {
    const saved = token && JSON.parse(localStorage.getItem('userInfo') || 'null')
    if (Number(saved?.id) > 0) userInfo = saved
  } catch {
    localStorage.removeItem('userInfo')
  }
  return { token, userInfo }
}

export const useUserStore = defineStore('user', {
  state: readSession,
  actions: {
    saveLoginResult(data: LoginVO | undefined) {
      if (!data || typeof data.token !== 'string' || !data.token.trim() || !(Number(data.userInfo?.id) > 0)) return
      // A reader must never pair a new token with the previous profile.
      localStorage.removeItem('userInfo')
      localStorage.setItem('token', data.token)
      localStorage.setItem('userInfo', JSON.stringify(data.userInfo))
      this.token = data.token
      this.userInfo = data.userInfo
      return data.token
    },
    useAccountToken(token: string) {
      if (!token || token === localStorage.getItem('token')) return
      localStorage.removeItem('userInfo')
      localStorage.setItem('token', token)
      this.token = token
      this.userInfo = null
    },
    async logout() {
      const token = localStorage.getItem('token') || ''
      try {
        await logoutApi(token)
      } catch {
        // Clearing this login remains possible while the server is unavailable.
      }
      if ((localStorage.getItem('token') || '') !== token) return
      this.token = ''
      this.userInfo = null
      localStorage.removeItem('token')
      localStorage.removeItem('userInfo')
    }
  }
})

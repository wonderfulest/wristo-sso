import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute, type RouteLocationNormalizedLoaded } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useI18n } from '@/i18n'
import { stripLocaleFromPath } from '@/store/locale'
import { useUserStore } from '@/store/user'

// Keep in-progress input when only the language changes. A different account or link starts fresh.
export function accountFormIdentity(route: RouteLocationNormalizedLoaded) {
  const path = stripLocaleFromPath(route.path)
  if (/^\/(?:change-email|set-password|forgot-password|reset-password)\/?$/.test(path)) {
    return JSON.stringify([path, route.query])
  }
}

function accountReturnAddress(value: unknown): string {
  if (typeof value !== 'string' || !value) return ''
  try {
    const destination = new URL(value, window.location.origin)
    if (destination.username || destination.password) return ''
    const firstParty = destination.protocol === 'https:' && /(^|\.)wristo\.(io|cn)$/i.test(destination.hostname)
    const local = (host: string) => host === 'localhost' || host === '127.0.0.1'
    const development = local(window.location.hostname) && local(destination.hostname) && /^https?:$/.test(destination.protocol)
    return firstParty || development || destination.origin === window.location.origin ? destination.href : ''
  } catch {
    return ''
  }
}

// Keep each form bound to the account that opened it, including in-flight replies and delayed navigation.
export function useAccountSession() {
  const route = useRoute()
  const user = useUserStore()
  const { t } = useI18n()
  const currentEmail = ref(typeof route.query.email === 'string' ? route.query.email.trim() : '')
  const redirectUri = accountReturnAddress(route.query.redirect_uri)
  const initialRoute = accountFormIdentity(route)
  const supplied = typeof route.query.token === 'string' ? route.query.token : ''
  const token = supplied || localStorage.getItem('token') || ''
  const active = ref(false)
  let redirect: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  function isCurrent() {
    if (disposed || accountFormIdentity(route) !== initialRoute) return false
    if (active.value && localStorage.getItem('token') !== token) {
      active.value = false
      clearTimeout(redirect)
      ElMessage.error(t('account.loginFirst'))
    }
    return active.value
  }

  function returnToAccount() {
    if (!redirectUri || !isCurrent()) return
    clearTimeout(redirect)
    redirect = setTimeout(() => {
      if (isCurrent()) window.location.assign(redirectUri)
    }, 2000)
  }

  onMounted(() => {
    if (supplied) user.useAccountToken(supplied)
    active.value = !!token
    if (!token) ElMessage.error(t('account.loginFirst'))
    window.addEventListener('storage', isCurrent)
  })

  onUnmounted(() => {
    disposed = true
    window.removeEventListener('storage', isCurrent)
    clearTimeout(redirect)
  })

  return { currentEmail, token, active, isCurrent, returnToAccount, redirectUri }
}

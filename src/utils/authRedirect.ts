import router from '@/router'

let isRedirectingToAuth = false

export function clearLocalAuthState() {
  localStorage.removeItem('token')
  localStorage.removeItem('userInfo')
}

export async function redirectToAuthPage() {
  if (isRedirectingToAuth) {
    return
  }
  isRedirectingToAuth = true

  try {
    clearLocalAuthState()
    if (!router.currentRoute.value.path.endsWith('/auth')) {
      await router.replace('/auth')
    }
  } finally {
    isRedirectingToAuth = false
  }
}

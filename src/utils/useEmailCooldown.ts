import { onUnmounted, ref } from 'vue'

export function useEmailCooldown() {
  const sendCooldown = ref(0)
  let timer: ReturnType<typeof setInterval> | undefined
  let deadline = 0

  function stop() {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', refresh)
  }

  function refresh() {
    // A hidden browser tab may run only one callback during an entire minute.
    sendCooldown.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
    if (!sendCooldown.value) stop()
  }

  function startCooldown() {
    stop()
    deadline = Date.now() + 60_000
    refresh()
    timer = setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
  }

  onUnmounted(stop)
  return { sendCooldown, startCooldown }
}

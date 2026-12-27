const running = new Set<object>()
let lock: WakeLockSentinel | undefined

const warn = (event: BeforeUnloadEvent) => event.preventDefault()

// Browsers drop the lock when the tab is hidden, so it is asked for again on return.
async function keepAwake(): Promise<void> {
  if (document.visibilityState !== 'visible') return
  lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
  if (!running.size) void lock?.release()
}

export const isBusy = (): boolean => running.size > 0

/** While something runs, the logo moves, the screen stays on and closing the tab asks first. */
export function setBusy(owner: object, busy: boolean): void {
  const before = running.size > 0
  if (busy) running.add(owner)
  else running.delete(owner)
  const now = running.size > 0
  if (now === before) return

  document.documentElement.toggleAttribute('data-busy', now)
  if (now) {
    window.addEventListener('beforeunload', warn)
    document.addEventListener('visibilitychange', keepAwake)
    void keepAwake()
  } else {
    window.removeEventListener('beforeunload', warn)
    document.removeEventListener('visibilitychange', keepAwake)
    void lock?.release()
    lock = undefined
  }
}

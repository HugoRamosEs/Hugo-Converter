import { useEffect, useState, useSyncExternalStore } from 'react'
import { DownloadQueue, EMPTY } from '../lib/queue'

/** Connects the queue to React. While it runs, the screen stays on and closing the tab asks first. */
export function useDownloads() {
  const [queue] = useState(() => new DownloadQueue())
  const snapshot = useSyncExternalStore(queue.subscribe, queue.getSnapshot, () => EMPTY)

  useEffect(() => {
    if (!snapshot.running) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    let lock: WakeLockSentinel | undefined
    // Browsers drop the lock when the tab is hidden, so it is asked for again on return.
    const keepAwake = async () => {
      if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
    }
    void keepAwake()
    window.addEventListener('beforeunload', warn)
    document.addEventListener('visibilitychange', keepAwake)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('visibilitychange', keepAwake)
      void lock?.release()
    }
  }, [snapshot.running])

  return { queue, ...snapshot }
}

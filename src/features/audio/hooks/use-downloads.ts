import { useState, useSyncExternalStore } from 'react'
import { DownloadQueue, EMPTY } from '../lib/queue'

/** Connects the queue to React. */
export function useDownloads() {
  const [queue] = useState(() => new DownloadQueue())
  const snapshot = useSyncExternalStore(queue.subscribe, queue.getSnapshot, () => EMPTY)
  return { queue, ...snapshot }
}

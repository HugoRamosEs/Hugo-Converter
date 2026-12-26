import { useRef, useState } from 'react'
import { AppError, toErrorCode, type ErrorCode } from '@/lib/errors'
import { parseLink } from '@/lib/links'
import type { Resolved } from '@/lib/types'
import { getJson } from '../lib/api'

type State = { status: 'idle'; error?: ErrorCode } | { status: 'loading'; blocked: boolean } | { status: 'ready'; result: Resolved }

/** Looks up what a link contains. A new search cancels the previous one. */
export function useResolve() {
  const [state, setState] = useState<State>({ status: 'idle' })
  const request = useRef<AbortController | null>(null)

  const clear = () => {
    request.current?.abort()
    setState({ status: 'idle' })
  }

  const resolve = async (url: string) => {
    request.current?.abort()
    if (!parseLink(url)) return setState({ status: 'idle', error: 'invalid_link' })

    const controller = new AbortController()
    request.current = controller
    const show = (next: State) => {
      if (!controller.signal.aborted) setState(next)
    }
    show({ status: 'loading', blocked: false })
    try {
      const onBlocked = () => show({ status: 'loading', blocked: true })
      show({ status: 'ready', result: await getJson<Resolved>('/api/resolve', { url }, onBlocked, controller.signal) })
    } catch (error) {
      show({ status: 'idle', error: error instanceof AppError ? toErrorCode(error) : 'network' })
    }
  }

  return { state, resolve, clear }
}

import 'server-only'
import { AppError, statusOf, toErrorCode } from '../lib/errors.ts'

const TIMEOUT_MS = 15_000

/** Fetches with a timeout and reports network failures as a known error. */
export async function request(url: string | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS), ...init })
  } catch (error) {
    throw new AppError('upstream', { cause: error })
  }
}

/** Like `request`, but the time limit covers only the wait for an answer, not a long download. */
export async function requestStream(url: string, headers: HeadersInit, signal: AbortSignal, send = request): Promise<Response> {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS)
  try {
    return await send(url, { headers, signal: AbortSignal.any([signal, timeout.signal]) })
  } finally {
    clearTimeout(timer)
  }
}

/** Fetches and parses JSON, mapping 404 to "not found". */
export async function requestJson<T>(url: string | URL, init?: RequestInit, send = request): Promise<T> {
  const response = await send(url, init)
  if (response.status === 404) throw new AppError('not_found')
  if (!response.ok) throw new AppError('upstream', { cause: response.status })
  return (await response.json()) as T
}

/** Wraps a GET handler so every failure becomes `{ error: code }`. */
export const route = (handler: (params: URLSearchParams, req: Request) => Promise<Response>) => async (req: Request) => {
  try {
    return await handler(new URL(req.url).searchParams, req)
  } catch (error) {
    const code = toErrorCode(error)
    if (code === 'upstream') console.error(error)
    return Response.json({ error: code }, { status: statusOf(code), headers: { 'Cache-Control': 'no-store' } })
  }
}

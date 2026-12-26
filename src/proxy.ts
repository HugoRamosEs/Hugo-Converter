import { NextResponse, type NextRequest } from 'next/server'
import { isLocale, LOCALE_COOKIE, preferredLocale } from '@/i18n/locales'

/** Sends "/" to the visitor's language and keeps the query, which may hold a shared link. */
export function proxy(request: NextRequest) {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value
  const url = request.nextUrl.clone()
  url.pathname = `/${isLocale(saved) ? saved : preferredLocale(request.headers.get('accept-language'))}`
  return NextResponse.redirect(url)
}

export const config = { matcher: '/' }

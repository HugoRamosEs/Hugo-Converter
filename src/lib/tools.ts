import type { MouseEvent } from 'react'
import { TOOLS, type Tool } from './types.ts'

/** Tool shown at an address such as "/en/images". The audio tool has the short one, "/en". */
export const toolOf = (pathname: string): Tool => TOOLS.find((tool) => tool === pathname.split('/')[2]) ?? 'audio'

export const pathOf = (locale: string, tool: Tool): string => (tool === 'audio' ? `/${locale}` : `/${locale}/${tool}`)

/**
 * Follows a link to a tool. All of them are already on the page, so the address changes without asking the server.
 * False when the browser opens it in another tab.
 */
export function openTool(event: MouseEvent, path: string): boolean {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false
  event.preventDefault()
  if (path !== window.location.pathname) window.history.pushState(null, '', path)
  return true
}

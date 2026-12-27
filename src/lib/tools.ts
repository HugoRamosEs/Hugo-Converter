import { TOOLS, type Tool } from './types.ts'

/** Tool shown at an address such as "/en/images". The audio tool has the short one, "/en". */
export const toolOf = (pathname: string): Tool => TOOLS.find((tool) => tool === pathname.split('/')[2]) ?? 'audio'

export const pathOf = (locale: string, tool: Tool): string => (tool === 'audio' ? `/${locale}` : `/${locale}/${tool}`)

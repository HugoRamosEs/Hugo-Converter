import { ImageResponse } from 'next/og'
import { loadDictionary } from '@/i18n/dictionaries'
import { isLocale, LOCALES } from '@/i18n/locales'
import { toolOf } from '@/lib/tools'
import { TOOLS } from '@/lib/types'

export const dynamic = 'force-static'
export const dynamicParams = false
export const generateStaticParams = () => LOCALES.flatMap((lang) => TOOLS.map((tool) => ({ lang, tool })))

const COLORS = { audio: '#e6002e', images: '#00806b', documents: '#1f5fd6' }
const FILES = { audio: ['MP4', 'MP3'], images: ['PNG', 'WebP'], documents: ['DOCX', 'PDF'] }

/** Picture shown when the page is shared. */
export async function GET(_: Request, { params }: RouteContext<'/[lang]/og/[tool]'>) {
  const { lang, tool: segment } = await params
  if (!isLocale(lang)) return new Response(null, { status: 404 })
  const tool = toolOf(`/${lang}/${segment}`)
  const { title } = (await loadDictionary(lang)).tools[tool]
  const color = COLORS[tool]
  const [from, to] = FILES[tool]
  return new ImageResponse(
    (
      <div style={{ display: 'flex', width: '100%', height: '100%', padding: 56, background: color }}>
        <div style={{ display: 'flex', flex: 1, borderRadius: 40, background: '#fff', overflow: 'hidden' }}>
          <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'space-between', padding: 56 }}>
            <div style={{ display: 'flex', alignItems: 'center', fontSize: 36, color: '#16181d' }}>
              <svg width="64" height="64" viewBox="0 0 24 24" aria-hidden="true" style={{ marginRight: 20 }}>
                <rect width="24" height="24" rx="6.5" fill={color} />
                <rect x="4.8" y="5" width="3.2" height="14" rx="1.6" fill="#fff" />
                <rect x="16" y="5" width="3.2" height="14" rx="1.6" fill="#fff" />
                <path fill="#fff" d="M7 10.6h3.6V9.2c0-.7.8-1.1 1.35-.65l3 2.75c.4.37.4 1.03 0 1.4l-3 2.75c-.55.45-1.35.05-1.35-.65v-1.4H7z" />
              </svg>
              Hugo Converter
            </div>
            <div style={{ display: 'flex', fontSize: 62, lineHeight: 1.12, color: '#16181d' }}>{title.split(' | ')[1]}</div>
          </div>
          <div style={{ display: 'flex', width: 400, alignItems: 'center', justifyContent: 'center', background: `${color}1f` }}>
            <Sheet label={from!} style={{ alignItems: 'flex-start', background: '#fff', color, border: `6px solid ${color}`, transform: 'rotate(-8deg)', marginRight: -90, marginBottom: 110 }} />
            <Sheet label={to!} style={{ background: color, color: '#fff', transform: 'rotate(5deg)', marginTop: 110 }} />
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  )
}

const Sheet = ({ label, style }: Readonly<{ label: string; style: React.CSSProperties }>) => (
  <div style={{ display: 'flex', alignItems: 'flex-end', width: 200, height: 250, padding: 22, borderRadius: 20, fontSize: 44, ...style }}>{label}</div>
)

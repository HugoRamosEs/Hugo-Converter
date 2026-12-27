import type { Metadata, Viewport } from 'next'
import { Mona_Sans } from 'next/font/google'
import { notFound } from 'next/navigation'
import { isLocale, LOCALES } from '@/i18n/locales'
import { START_SCRIPT } from '@/lib/theme'
import '../globals.css'

const font = Mona_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font-body', display: 'swap' })

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
const siteUrl = new URL(host ? `https://${host}` : 'http://localhost:3000')

export const dynamicParams = false
export const generateStaticParams = () => LOCALES.map((lang) => ({ lang }))

export const viewport: Viewport = {
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  colorScheme: 'light dark',
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  return {
    metadataBase: siteUrl,
    applicationName: 'Hugo Converter',
    manifest: `/${lang}/manifest.webmanifest`,
    appleWebApp: { title: 'Converter' },
  }
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params
  return (
    // The start script and the tools change these attributes before and after hydration.
    <html lang={lang} data-tool="audio" data-source="youtube" className={font.variable} suppressHydrationWarning>
      <body className="bg-desk text-ink font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: START_SCRIPT }} />
        {children}
      </body>
    </html>
  )
}

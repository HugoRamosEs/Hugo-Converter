import type { Metadata, Viewport } from 'next'
import { Figtree } from 'next/font/google'
import { notFound } from 'next/navigation'
import { loadDictionary } from '@/i18n/dictionaries'
import { isLocale, LOCALES } from '@/i18n/locales'
import { THEME_SCRIPT } from '@/lib/theme'
import '../globals.css'

const font = Figtree({ subsets: ['latin'], variable: '--font-body', display: 'swap' })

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
  const { title, description } = (await loadDictionary(lang)).meta
  return {
    metadataBase: siteUrl,
    title,
    description,
    applicationName: 'Hugo Converter',
    manifest: `/${lang}/manifest.webmanifest`,
    alternates: { canonical: `/${lang}`, languages: { en: '/en', es: '/es', 'x-default': '/' } },
    openGraph: { type: 'website', title, description, locale: lang },
    appleWebApp: { title: 'Converter' },
  }
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params
  return (
    // The theme script and the converter change these attributes before and after hydration.
    <html lang={lang} data-source="youtube" className={font.variable} suppressHydrationWarning>
      <body className="bg-shell text-base-content font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {children}
      </body>
    </html>
  )
}

import type { NextConfig } from 'next'
import { version } from './package.json'

const isDev = process.env.NODE_ENV === 'development'

// The browser may only talk to this app and to the public media servers it needs.
const contentSecurityPolicy = Object.entries({
  'default-src': "'self'",
  'script-src': `'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ''}`,
  'style-src': "'self' 'unsafe-inline'",
  'img-src': "'self' data: blob: https://i.ytimg.com https://*.sndcdn.com https://i.scdn.co",
  'connect-src':
    "'self' blob: data: https://i.ytimg.com https://*.sndcdn.com https://*.soundcloud.com https://*.soundcloud.cloud https://i.scdn.co",
  'worker-src': "'self' blob:",
  'object-src': "'none'",
  'base-uri': "'self'",
  'form-action': "'self'",
  'frame-ancestors': "'none'",
})
  .map(([name, value]) => `${name} ${value}`)
  .join('; ')

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_VERSION: version,
  },
  headers: () =>
    Promise.resolve([
    {
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: contentSecurityPolicy },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
  ]),
}

export default nextConfig

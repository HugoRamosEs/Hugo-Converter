import type { NextConfig } from 'next'
import { version } from './package.json'
import { ENGINES_URL } from './scripts/engines-url.mjs'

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
    NEXT_PUBLIC_ENGINES: ENGINES_URL,
  },
  // The PDF tool can also run on Node.js and mentions its file system, which browsers do not have.
  turbopack: { resolveAlias: { fs: { browser: './src/lib/empty.ts' } } },
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // Both are needed to run WebAssembly on several threads.
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
        ],
      },
      {
        // The build compresses these files, see scripts/engines.mjs.
        source: '/engines/:path*',
        headers: [
          { key: 'Content-Encoding', value: 'br' },
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        // LibreOffice builds functions from text. Its worker follows this policy, and the page keeps the strict one.
        source: '/engines/:version/office/:path*',
        headers: [{ key: 'Content-Security-Policy', value: "default-src 'self' blob:; script-src 'self' 'unsafe-eval'" }],
      },
    ]),
}

export default nextConfig

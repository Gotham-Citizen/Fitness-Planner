import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Vite exposes every VITE_* variable to the browser. Fail the build before a
// secret accidentally becomes part of a public bundle.
const assertNoPublicSecrets = (env) => {
  const risky = Object.keys(env).filter((key) =>
    key.startsWith('VITE_') && /SECRET|PASSWORD|TOKEN|CREDENTIAL/i.test(key),
  )
  if (risky.length) {
    throw new Error(`Refusing to build: secret-looking public env vars: ${risky.join(', ')}`)
  }
}

const contentSecurityPolicy = ({ apiOrigin, dev }) => {
  const wsOrigin = apiOrigin.startsWith('https://')
    ? `wss://${apiOrigin.slice('https://'.length)}`
    : apiOrigin.startsWith('http://')
      ? `ws://${apiOrigin.slice('http://'.length)}`
      : ''
  const connect = [`'self'`, apiOrigin, wsOrigin, ...(dev ? ['ws:', 'wss:'] : [])]
    .filter(Boolean)
    .join(' ')
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob: https:",
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ')
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  assertNoPublicSecrets(env)
  const dev = mode !== 'production'
  const apiOrigin = String(env.VITE_API_BASE || env.API_TARGET || '')
    .trim()
    .replace(/\/$/, '')
  const csp = contentSecurityPolicy({ apiOrigin, dev })

  return {
    base: process.env.VITE_BASE ?? '/',
    plugins: [
      react(),
      {
        name: 'security-csp',
        // Dev injects inline HMR / React Refresh scripts; a strict CSP there
        // blocks the preamble. Production HTML has no inline scripts.
        apply: 'build',
        transformIndexHtml: () => ([{
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
          injectTo: 'head-prepend',
        }]),
      },
    ],
    // Production bundles keep no diagnostic console output. Vite 8 uses oxc,
    // so define-based replacement is portable across bundlers.
    define: dev ? {} : {
      'console.log': '(() => {})',
      'console.info': '(() => {})',
      'console.warn': '(() => {})',
      'console.error': '(() => {})',
    },
    server: {
      // Fail loudly on a port clash instead of drifting to 5174 while the
      // browser and API proxy still assume 5173.
      strictPort: true,
      proxy: {
        '/api': {
          // Defaults to the local wrangler dev server (npm run dev runs both).
          // Set API_TARGET in .env to forward /api to your deployed Worker.
          target: env.API_TARGET ?? 'http://localhost:8787',
          changeOrigin: true,
          ws: true,
        },
      },
    },
  }
})

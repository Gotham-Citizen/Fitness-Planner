import { cloudflare } from "@cloudflare/vite-plugin"
import { defineConfig, loadEnv, type Plugin } from "vite"
import vinext from "vinext"

// @cloudflare/vite-plugin forwards every non-Vite WebSocket upgrade to the
// frontend Worker. Its dev handler ignores server.proxy rules with ws: true, so
// for /api/realtime both the Vite proxy and the Worker answer on the same
// socket, and the Worker's HTTP 404 corrupts the proxied stream. Guard the
// Cloudflare upgrade listener (identified by its miniflare dispatchFetch call)
// so paths owned by a WebSocket proxy rule go to Vite's proxy alone. Remove
// this once workers-sdk#16661 ships.
const leaveProxiedWebSocketsToVite = (): Plugin => ({
  name: "leave-proxied-websockets-to-vite",
  enforce: "pre",
  configureServer(server) {
    const httpServer = server.httpServer
    if (!httpServer) return
    const wsPrefixes = Object.entries(server.config.server.proxy ?? {}).flatMap(([context, raw]) => {
      if (!raw) return []
      const options = typeof raw === "string" ? { target: raw } : raw
      const target = options.target?.toString() ?? ""
      const isWebSocketProxy = Boolean(options.ws) || /^wss?:\/\//.test(target)
      return isWebSocketProxy ? [context] : []
    })
    if (wsPrefixes.length === 0) return
    const ownsUpgrade = (url: string) =>
      wsPrefixes.some((context) =>
        context.startsWith("^") ? new RegExp(context).test(url) : url.startsWith(context),
      )
    const originalOn = httpServer.on.bind(httpServer)
    type UpgradeListener = (request: unknown, socket: unknown, head: unknown) => unknown
    httpServer.on = ((event: string | symbol, listener: UpgradeListener) => {
      const isCloudflareListener = event === "upgrade" && String(listener).includes("dispatchFetch")
      if (!isCloudflareListener) return originalOn(event, listener)
      const guarded: UpgradeListener = (request, socket, head) => {
        const url = (request as { url?: string }).url
        if (typeof url === "string" && ownsUpgrade(url)) return undefined
        return listener(request, socket, head)
      }
      return originalOn(event, guarded)
    }) as typeof httpServer.on
  },
})

// NEXT_PUBLIC_* variables go into the browser bundle. Fail the build before a
// secret accidentally becomes public.
const assertNoPublicSecrets = (env: Record<string, string>) => {
  const risky = Object.keys(env).filter((key) =>
    key.startsWith("NEXT_PUBLIC_") && /SECRET|PASSWORD|TOKEN|CREDENTIAL/i.test(key),
  )
  if (risky.length) {
    throw new Error(`Refusing to build: secret-looking public env vars: ${risky.join(", ")}`)
  }
}

// vinext on Cloudflare Workers: the App Router runs on Vite, the Worker entry
// is vinext/server/fetch-handler (see cloudflare.config.ts).
// https://vinext.dev/docs/deploying/cloudflare
export default defineConfig(({ command, isPreview, mode }) => {
  if (command === "serve" && !isPreview) {
    // Local dev: keep API calls same-origin so the browser goes through the
    // Vite /api proxy to the local API Worker. NEXT_PUBLIC_API_BASE still feeds
    // production builds; set API_TARGET to point the dev proxy elsewhere.
    // Clearing process.env also stops vinext's dotenv load from refilling it.
    process.env.NEXT_PUBLIC_API_BASE = ""
  }
  const env = loadEnv(mode, process.cwd(), "")
  assertNoPublicSecrets(env)
  const dev = mode !== "production"
  if (!dev && !env.NEXT_PUBLIC_API_BASE) {
    console.warn("[vinext] NEXT_PUBLIC_API_BASE is empty: the browser will call /api on the frontend Worker, which has no API routes.")
  }

  return {
    plugins: [
      leaveProxiedWebSocketsToVite(),
      vinext(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
      }),
    ],
    // Production bundles keep no diagnostic console output. Vite 8 uses oxc,
    // so define-based replacement is portable across bundlers.
    define: dev ? {} : {
      "console.log": "(() => {})",
      "console.info": "(() => {})",
      "console.warn": "(() => {})",
      "console.error": "(() => {})",
    },
    server: {
      // Fail loudly on a port clash instead of drifting to 5174 while the
      // browser and API proxy still assume 5173.
      port: 5173,
      strictPort: true,
      // Listen on the LAN so a phone on the same Wi-Fi can open the app at
      // http://<this-computer's-IPv4>:5173. /api stays same-origin through
      // the dev proxy, so the phone never needs port 8787. Windows may ask
      // to allow Node through the firewall the first time.
      host: true,
      proxy: {
        "/api": {
          // Defaults to the local wrangler dev server (npm run dev runs both).
          // Set API_TARGET in .env to forward /api to your deployed Worker.
          target: env.API_TARGET ?? "http://localhost:8787",
          changeOrigin: true,
          ws: true,
        },
      },
    },
  }
})

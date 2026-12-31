import { bindings, defineConfig, defineWorker } from "cf/config"

// Frontend Worker (Next.js via vinext). The API Worker, Durable Object and
// crons stay in server/wrangler.jsonc. DNS for the custom domain must be in
// the same Cloudflare account; deploy attaches the domain and its certificate.
export default defineConfig({
  worker: defineWorker({
    name: "fitness-planner-web",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-23",
    domains: ["fitness-planner.fit"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      // The frontend Worker never serves /api (the browser calls the API Worker
      // directly), so /api skips the Worker. In dev this lets the Vite proxy
      // forward /api to the local API Worker on port 8787.
      runWorkerFirst: ["/*", "!/api/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
    },
  }),
})

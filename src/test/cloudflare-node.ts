// Test stand-in for the Cloudflare Workers `cloudflare:node` virtual module.
// The worker test mocks this module; it exists so Vite can resolve the import.
export const httpServerHandler = () => ({
  fetch: async () => new Response(null, { status: 503 }),
})

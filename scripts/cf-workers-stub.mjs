// Stand-in for `cloudflare:workers` in the local Node dev server.
export const env = globalThis.__CLOUDFLARE_ENV__ ?? process.env

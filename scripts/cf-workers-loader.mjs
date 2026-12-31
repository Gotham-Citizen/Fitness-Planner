// Node loader for local dev: map the Worker-only `cloudflare:workers` module
// to a stub that exposes the environment the dev server builds from .env,
// server/.dev.vars and server/wrangler.jsonc.
const stub = new URL("./cf-workers-stub.mjs", import.meta.url).href

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "cloudflare:workers") {
    return { url: stub, shortCircuit: true }
  }
  return nextResolve(specifier, context)
}

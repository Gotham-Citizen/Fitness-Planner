// Preflight check for `npm run deploy:api`.
// Stops before wrangler deploy while the HYPERDRIVE binding in
// server/wrangler.jsonc still uses the placeholder id.

import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const PLACEHOLDER_ID = '00000000000000000000000000000000'

try {
  process.loadEnvFile(resolve(process.cwd(), '.env'))
} catch {
  // No .env file: rely on the real environment.
}

const configPath = resolve(process.cwd(), process.argv[2] ?? 'server/wrangler.jsonc')

function stripJsonc(text) {
  let out = ''
  let inString = false
  let escaped = false
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    const next = text[i + 1]
    if (inString) {
      out += ch
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      i += 1
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
      i += 1
      continue
    }
    if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1
      i += 2
      continue
    }
    out += ch
    i += 1
  }
  return out
}

let config
try {
  config = JSON.parse(stripJsonc(await readFile(configPath, 'utf8')))
} catch (err) {
  console.error(`API deploy stopped: could not read ${configPath}.`)
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
}

const hyperdrive = Array.isArray(config.hyperdrive) ? config.hyperdrive : []
const binding = hyperdrive.find((item) => item && item.binding === 'HYPERDRIVE') ?? hyperdrive[0]
const id = typeof binding?.id === 'string' ? binding.id.trim() : ''
const idMissing = !id || id === PLACEHOLDER_ID

if (!idMissing) {
  process.exit(0)
}

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL)

console.error('API deploy stopped: the HYPERDRIVE Hyperdrive config is not set yet.')
console.error('')
console.error('Missing:')
if (binding && id === PLACEHOLDER_ID) {
  console.error(`  - A real Hyperdrive config id in ${configPath} (still the placeholder ${PLACEHOLDER_ID}).`)
} else if (binding) {
  console.error(`  - A Hyperdrive config id for the ${binding.binding} binding in ${configPath}.`)
} else {
  console.error(`  - A HYPERDRIVE binding in ${configPath}.`)
}
if (!hasDatabaseUrl) {
  console.error('  - DATABASE_URL in .env or the environment (your Neon connection string).')
}
console.error('')
console.error('To fix:')
if (!hasDatabaseUrl) {
  console.error('  1. Put your Neon connection string in .env as DATABASE_URL.')
}
console.error('  2. Create the Hyperdrive config:')
console.error('       npx wrangler hyperdrive create fitness-db --connection-string="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"')
console.error(`  3. Replace the id in ${configPath} with the returned id.`)
console.error('  4. Run: npm run deploy:api')
process.exit(1)

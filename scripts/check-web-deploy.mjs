// Preflight check for `npm run deploy:web`.
// Stops before building or uploading when Cloudflare auth is missing or
// NEXT_PUBLIC_API_BASE is empty.

import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

try {
  process.loadEnvFile(resolve(process.cwd(), '.env'))
} catch {
  // No .env file: rely on the real environment.
}

const hasToken = Boolean(process.env.CLOUDFLARE_API_TOKEN?.trim())
const hasAccountId = Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim())
const apiBase = (process.env.NEXT_PUBLIC_API_BASE ?? '').trim()
const hasApiBase = apiBase.length > 0

function hasCfLogin() {
  const cfBin = resolve(process.cwd(), 'node_modules/cf/bin/cf')
  const result = spawnSync(process.execPath, [cfBin, 'auth', 'whoami'], {
    encoding: 'utf8',
    timeout: 20_000,
  })
  if (!result.stdout) return false
  try {
    const start = result.stdout.indexOf('{')
    const end = result.stdout.lastIndexOf('}')
    if (start === -1 || end <= start) return false
    const status = JSON.parse(result.stdout.slice(start, end + 1))
    return status.authenticated === true
  } catch {
    return false
  }
}

const hasAuth = hasToken ? hasAccountId : hasCfLogin()

if (hasAuth && hasApiBase) {
  process.exit(0)
}

console.error('Frontend deploy stopped: deploy prerequisites are not ready.')
console.error('')
console.error('Missing:')
if (!hasAuth) {
  if (hasToken) {
    console.error('  - CLOUDFLARE_ACCOUNT_ID in .env or the environment (required with CLOUDFLARE_API_TOKEN).')
  } else {
    console.error('  - Cloudflare login: set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, or run npx cf auth login.')
  }
}
if (!hasApiBase) {
  console.error('  - NEXT_PUBLIC_API_BASE in .env or the environment (the URL of the API Worker).')
}
console.error('')
console.error('To fix:')
let step = 1
if (!hasAuth) {
  if (hasToken) {
    console.error(`  ${step++}. Set CLOUDFLARE_ACCOUNT_ID in the environment (required with CLOUDFLARE_API_TOKEN).`)
    console.error('     In GitHub Actions, add it as a repository secret (Settings > Secrets and variables > Actions).')
  } else {
    console.error(`  ${step++}. Run: npx cf auth login`)
    console.error('     Or set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment.')
    console.error('     In GitHub Actions, add them as repository secrets (Settings > Secrets and variables > Actions).')
  }
}
if (!hasApiBase) {
  console.error(`  ${step++}. Put this in .env or the environment: NEXT_PUBLIC_API_BASE=https://fitness-planner.fit`)
  console.error('     In GitHub Actions, add it as a repository variable.')
}
console.error(`  ${step++}. Run: npm run deploy:web`)
process.exit(1)

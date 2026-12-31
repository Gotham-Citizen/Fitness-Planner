// SSRF guards for server-side fetches. Everything here fails closed:
// unknown hosts / private addresses / redirect chains are rejected before a
// request is issued.

import { env } from 'cloudflare:workers'

const envVars = env as unknown as {
  PUBLIC_API_ORIGIN?: string
  GIF_COVER_HOSTS?: string
}

const DNS_URL = 'https://cloudflare-dns.com/dns-query'

interface DnsAnswer {
  type?: number
  data?: string
}

interface DnsResponse {
  Answer?: DnsAnswer[]
}

export const configuredApiOrigin = (): URL | null => {
  const raw = String(envVars.PUBLIC_API_ORIGIN ?? process.env.PUBLIC_API_ORIGIN ?? '').trim()
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    return url
  } catch {
    return null
  }
}

const allowlistedHosts = (): Set<string> => {
  const hosts = new Set<string>()
  const origin = configuredApiOrigin()
  if (origin) hosts.add(origin.hostname.toLowerCase())
  for (const entry of String(envVars.GIF_COVER_HOSTS ?? process.env.GIF_COVER_HOSTS ?? '').split(',')) {
    const host = entry.trim().toLowerCase()
    if (host) hosts.add(host)
  }
  return hosts
}

const isIpLiteral = (host: string): boolean =>
  /^\[?[0-9a-f:.]+\]?$/i.test(host) && (host.includes(":") || /[0-9a-f]/i.test(host))

const parseIpv4 = (host: string): number[] | null => {
  const parts = host.split('.')
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) return null
  const octets = parts.map(Number)
  if (octets.some((n) => n > 255)) return null
  return octets
}

const isPrivateIpv4 = (octets: number[]): boolean => {
  const [a, b, c] = octets
  return (
    a === 0
    || a === 10
    || a === 127
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 0 && c === 0)
    || (a === 192 && b === 0 && c === 2)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19))
    || (a === 198 && b === 51 && c === 100)
    || (a === 203 && b === 0 && c === 113)
    || a >= 224
  )
}

const isPrivateIpv6 = (value: string): boolean => {
  const host = value.replace(/^\[|\]$/g, '').toLowerCase()
  if (host === '::' || host === '::1') return true
  if (host.startsWith('::ffff:')) {
    const mapped = host.slice(7)
    const v4 = parseIpv4(mapped)
    return !v4 || isPrivateIpv4(v4)
  }
  if (host.startsWith('fc') || host.startsWith('fd')) return true // ULA
  if (/^fe[89ab]/.test(host)) return true // link-local
  if (host.startsWith('ff')) return true // multicast
  if (host.startsWith('2001:db8')) return true // documentation
  return false
}

const isPublicIp = (address: unknown): boolean => {
  const host = String(address).trim().replace(/\.$/, '')
  const v4 = parseIpv4(host)
  if (v4) return !isPrivateIpv4(v4)
  if (host.includes(':')) return !isPrivateIpv6(host)
  return false
}

const isConfiguredLocalOrigin = (url: URL): boolean => {
  const origin = configuredApiOrigin()
  if (!origin) return false
  return origin.hostname === url.hostname && origin.port === url.port
}

export const validateFetchUrl = (raw: unknown): URL => {
  const url = new URL(String(raw))
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('unsupported protocol')
  if (url.username || url.password) throw new Error('credentials are not allowed')
  const host = url.hostname.toLowerCase()
  if (!allowlistedHosts().has(host)) throw new Error('host is not allowed')
  if (host.endsWith('.localhost') || /^(localhost|internal|.*\.(local|internal|test|example|invalid|arpa))$/.test(host)) {
    if (!isConfiguredLocalOrigin(url)) throw new Error('host is not allowed')
    return url
  }
  if (isIpLiteral(host)) {
    if (!isPublicIp(host) && !isConfiguredLocalOrigin(url)) throw new Error('ip is not allowed')
    return url
  }
  return url
}

// Resolve DNS through DoH and reject when *any* answer is private: a mixed
// answer is a common DNS-rebinding / dual-stack bypass.
const resolveAddresses = async (hostname: string): Promise<string[]> => {
  const answers: string[] = []
  for (const type of ['A', 'AAAA']) {
    const response = await fetch(`${DNS_URL}?name=${encodeURIComponent(hostname)}&type=${type}`, {
      headers: { Accept: 'application/dns-json' },
      cf: { cacheTtl: 60 },
    })
    if (!response.ok) throw new Error(`dns lookup failed (${type})`)
    const data = (await response.json()) as DnsResponse | null
    for (const answer of data?.Answer ?? []) {
      if (answer?.type === (type === 'A' ? 1 : 28) && typeof answer.data === 'string') {
        answers.push(answer.data)
      }
    }
  }
  if (answers.length === 0) throw new Error('no dns answers')
  return answers
}

export const assertPublicDestination = async (url: URL): Promise<void> => {
  const host = url.hostname.toLowerCase()
  const configuredLocal = isConfiguredLocalOrigin(url)
  if (isIpLiteral(host)) {
    if (!isPublicIp(host) && !configuredLocal) throw new Error('ip is not allowed')
    return
  }
  if (host.endsWith('.localhost') || /^(localhost|.*\.(local|internal|test|example|invalid|arpa))$/.test(host)) {
    if (!configuredLocal) throw new Error('host is not allowed')
    return
  }
  const addresses = await resolveAddresses(host)
  if (!configuredLocal && addresses.some((address) => !isPublicIp(address))) {
    throw new Error('private address is not allowed')
  }
}

const timeoutSignal = (): AbortSignal => {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(6000)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  controller.signal.addEventListener('abort', () => clearTimeout(timer))
  return controller.signal
}

// Manual redirects let us re-run every check on each hop.
export const fetchSafe = async (rawUrl: unknown): Promise<Response> => {
  let url = validateFetchUrl(rawUrl)
  const maxHops = 3
  for (let hop = 0; hop < maxHops; hop += 1) {
    await assertPublicDestination(url)
    const response = await fetch(url.toString(), {
      redirect: 'manual',
      signal: timeoutSignal(),
      headers: { 'User-Agent': 'FitnessApp/1.0 (+gif-cover)' },
      cf: { cacheTtl: 86400, cacheEverything: true },
    })
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location')
      if (!location) throw new Error('redirect without location')
      url = validateFetchUrl(new URL(location, url).toString())
      continue
    }
    return response
  }
  throw new Error('too many redirects')
}

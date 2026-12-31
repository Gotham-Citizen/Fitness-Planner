// Local smoke test for the realtime path through the Vite dev proxy.
//
// Start the local stack first (API Worker + Vite, with the test data seeded),
// then run: npm run smoke:realtime
//
// It logs in through the Vite proxy, gets a realtime ticket, opens a WebSocket,
// sends a throw from a smoke friend account, checks that the throw event
// arrives, closes the socket, and reconnects with a fresh ticket.
//
// The friend account is created through the API. The accepted friendship and
// one throw item are inserted directly, so this script needs the same database
// the local API Worker uses: SMOKE_DATABASE_URL,
// CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE,
// DATABASE_URL_UNPOOLED, or DATABASE_URL.
//
// Optional env:
//   SMOKE_BASE_URL   default http://127.0.0.1:5173
//   SMOKE_EMAIL      default 123456@gmail.com
//   SMOKE_PASSWORD   default 123456

import { resolve } from 'node:path'

import pg from 'pg'
import WebSocket from 'ws'

try {
  process.loadEnvFile(resolve(process.cwd(), '.env'))
} catch {
  // No .env file: rely on the real environment.
}

const BASE_URL = (process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '')
const EMAIL = process.env.SMOKE_EMAIL || '123456@gmail.com'
const PASSWORD = process.env.SMOKE_PASSWORD || '123456'
const FRIEND_EMAIL = 'smoke-realtime-friend@example.com'
const FRIEND_NAME = 'Smoke Friend'
const DATABASE_URL =
  process.env.SMOKE_DATABASE_URL ||
  process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE ||
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS || 10_000)

class ApiClient {
  constructor() {
    this.cookies = new Map()
    this.csrf = ''
  }

  storeCookies(response) {
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const pair = line.split(';')[0]
      const eq = pair.indexOf('=')
      if (eq > 0) this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
    }
  }

  async request(path, { method = 'GET', body, headers = {} } = {}) {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
    let response
    try {
      response = await fetch(`${BASE_URL}${path}`, {
        method,
        headers: {
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...(cookie ? { cookie } : {}),
          ...(method !== 'GET' && this.csrf ? { 'x-csrf-token': this.csrf } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      })
    } catch (error) {
      throw new Error(`Could not reach ${BASE_URL}. Start the local dev servers first. (${error.cause?.message ?? error.message})`)
    }
    this.storeCookies(response)
    const text = await response.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      // Keep data null for non-JSON error bodies.
    }
    if (!response.ok) {
      const error = new Error(`${method} ${path} failed: ${response.status} ${data?.error ?? text}`)
      error.status = response.status
      error.data = data
      throw error
    }
    return data
  }

  async csrfToken() {
    const data = await this.request('/api/auth/csrf')
    this.csrf = data.csrfToken
    return this.csrf
  }

  async login(email, password) {
    await this.csrfToken()
    const data = await this.request('/api/auth/login', { method: 'POST', body: { email, password } })
    this.csrf = data.csrfToken || this.csrf
    return data.user
  }

  async ensureAccount(email, password, name) {
    try {
      return await this.login(email, password)
    } catch (error) {
      if (error.status !== 401) throw error
    }
    await this.csrfToken()
    const data = await this.request('/api/auth/signup', {
      method: 'POST',
      body: { email, password, name, language: 'en', bodyweight: 70, bodyweightUnit: 'kg' },
    })
    this.csrf = data.csrfToken || this.csrf
    return data.user
  }
}

const withTimeout = (promise, label) => {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), TIMEOUT_MS)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

const wsBase = () => {
  const url = new URL(BASE_URL)
  return `${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${url.host}`
}

// One listener stays attached from the start, so an event that arrives between
// two waits is stored instead of being lost.
const openRoom = async (client, room) => {
  const { ticket } = await client.request(`/api/realtime/ticket?room=${encodeURIComponent(room)}`)
  const url = `${wsBase()}/api/realtime?room=${encodeURIComponent(room)}&ticket=${encodeURIComponent(ticket)}`
  const socket = new WebSocket(url)
  const buffered = []
  const waiters = new Set()
  let closed = null

  const rejectWaiters = (error) => {
    for (const waiter of [...waiters]) {
      waiters.delete(waiter)
      waiter.reject(error)
    }
  }

  socket.addEventListener('message', (event) => {
    let message
    try {
      message = JSON.parse(String(event.data))
    } catch {
      return
    }
    for (const waiter of [...waiters]) {
      if (!waiter.predicate(message)) continue
      waiters.delete(waiter)
      waiter.resolve(message)
      return
    }
    buffered.push(message)
  })
  socket.addEventListener('error', () => {
    closed = 'error'
    rejectWaiters(new Error(`WebSocket error for ${room}`))
  })
  socket.addEventListener('close', (event) => {
    closed = event.code
    rejectWaiters(new Error(`WebSocket closed (${event.code}) for ${room}`))
  })

  const waitFor = (predicate, label) => {
    const index = buffered.findIndex(predicate)
    if (index !== -1) return Promise.resolve(buffered.splice(index, 1)[0])
    if (closed !== null) return Promise.reject(new Error(`WebSocket closed (${closed}) while waiting for ${label}`))
    let waiter
    const promise = new Promise((resolve, reject) => {
      waiter = { predicate, resolve, reject }
      waiters.add(waiter)
    })
    return withTimeout(promise, label).finally(() => waiters.delete(waiter))
  }

  try {
    await waitFor((message) => message.type === 'connected', `${room} connected`)
  } catch (error) {
    socket.close()
    throw error
  }
  return { socket, waitFor }
}

const closeRoom = (room) => {
  if (!room) return Promise.resolve()
  return withTimeout(
    new Promise((resolveClose) => {
      const { socket } = room
      if (socket.readyState === WebSocket.CLOSED) return resolveClose()
      socket.addEventListener('close', () => resolveClose(), { once: true })
      // A dropped connection gives the same 1006 close as an API restart. The
      // local proxy does not finish a graceful close handshake, so terminate.
      socket.terminate()
    }),
    'socket close',
  )
}

const seedFriend = async (friendId) => {
  const client = new pg.Client({ connectionString: DATABASE_URL })
  await client.connect()
  try {
    const main = await client.query('SELECT id FROM users WHERE email = $1', [EMAIL])
    if (main.rowCount === 0) {
      throw new Error(`Test account ${EMAIL} is not in the database. Run npm run db:test first.`)
    }
    const mainId = main.rows[0].id
    const now = new Date().toISOString()
    await client.query(
      `INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
       VALUES ($1, $2, $3, 'accepted', $4, $4)
       ON CONFLICT (requester_id, addressee_id)
       DO UPDATE SET status = 'accepted', updated_at = EXCLUDED.updated_at`,
      ['smoke-realtime-friendship', mainId, friendId, now],
    )
    await client.query(
      `INSERT INTO user_throw_items (user_id, type, count)
       VALUES ($1, 'egg', 5)
       ON CONFLICT (user_id, type) DO UPDATE SET count = 5`,
      [friendId],
    )
  } finally {
    await client.end()
  }
}

const main = async () => {
  if (!DATABASE_URL) {
    throw new Error('Set SMOKE_DATABASE_URL, CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE, or DATABASE_URL.')
  }
  console.log(`Realtime smoke test through ${BASE_URL}`)

  const user = new ApiClient()
  let userInfo
  try {
    userInfo = await user.login(EMAIL, PASSWORD)
  } catch (error) {
    if (error.status === 401) {
      throw new Error(`Could not log in as ${EMAIL}. Check SMOKE_EMAIL/SMOKE_PASSWORD and run npm run db:test.`)
    }
    throw error
  }

  const friend = new ApiClient()
  const friendInfo = await friend.ensureAccount(FRIEND_EMAIL, PASSWORD, FRIEND_NAME)
  await seedFriend(friendInfo.id)
  console.log('ok: logged in and prepared the smoke friend')

  const room = `throw:${userInfo.id}`
  const sendThrow = async () => {
    const data = await friend.request('/api/throws', {
      method: 'POST',
      body: { toUserId: userInfo.id, type: 'egg', count: 1, source: 'smoke' },
    })
    return data.throw
  }

  let socket = null
  let reconnected = null
  try {
    socket = await openRoom(user, room)
    console.log('ok: ticket and WebSocket connected through the proxy')

    const firstThrow = await sendThrow()
    const received = await socket.waitFor(
      (message) => message.type === 'throw' && message.throw?.id === firstThrow.id,
      'throw event',
    )
    console.log(`ok: received throw event ${received.throw.id}`)

    await closeRoom(socket)
    socket = null
    console.log('ok: socket closed')

    reconnected = await openRoom(user, room)
    const secondThrow = await sendThrow()
    await reconnected.waitFor(
      (message) => message.type === 'throw' && message.throw?.id === secondThrow.id,
      'throw event after reconnect',
    )
    await closeRoom(reconnected)
    reconnected = null
    console.log('ok: reconnected with a fresh ticket and received another throw event')
    console.log('SMOKE PASSED')
  } finally {
    await closeRoom(socket).catch(() => {})
    await closeRoom(reconnected).catch(() => {})
  }
}

main().catch((error) => {
  console.error(`SMOKE FAILED: ${error?.message ?? error}`)
  process.exitCode = 1
})

/* global WebSocketPair */
// Durable Object websocket rooms. Rooms are ephemeral (no persisted state):
// REST handlers issue short-lived tickets and POST broadcasts to the room.
// Polling remains the durable fallback for clients that cannot hold a socket.

import { env } from 'cloudflare:workers'

const normalizeOrigin = (value) => String(value ?? '').trim().replace(/\/$/, '')

// Called from REST handlers. Realtime is best-effort: a missing binding or a
// failed stub fetch never breaks the REST response.
export const broadcastRoom = (runtimeEnv, room, message) => {
  const binding = runtimeEnv?.PK_REALTIME ?? env?.PK_REALTIME
  if (!binding?.idFromName || !binding?.get) return
  try {
    const stub = binding.get(binding.idFromName(room))
    void stub
      .fetch(`https://realtime.internal/${encodeURIComponent(room)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'broadcast', message }),
      })
      .catch(() => {})
  } catch {
    // Ignore: polling covers clients that missed the push.
  }
}

export const originAllowed = (request, runtimeEnv) => {
  const origin = normalizeOrigin(request.headers.get('Origin'))
  if (!origin) return true
  const allowed = new Set(
    String(runtimeEnv.CORS_ORIGIN ?? env?.CORS_ORIGIN ?? process.env.CORS_ORIGIN ?? '')
      .split(',')
      .map(normalizeOrigin)
      .filter(Boolean),
  )
  if (allowed.has(origin)) return true
  // Local Vite dev sends an Origin that is not in the production allowlist.
  try {
    const url = new URL(origin)
    const self = new URL(request.url)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    const selfLocal = ['localhost', '127.0.0.1', '[::1]'].includes(self.hostname)
    return local && selfLocal
  } catch {
    return false
  }
}

export class RealtimeRoom {
  constructor(state) {
    this.state = state
    this.sockets = new Set()
    const restored = typeof state.getWebSockets === 'function' ? state.getWebSockets() : []
    for (const socket of restored) this.sockets.add(socket)
  }

  async fetch(request) {
    const upgrade = String(request.headers.get('Upgrade') ?? '').toLowerCase()
    if (upgrade === 'websocket') {
      const pair = new WebSocketPair()
      const client = pair[0]
      const server = pair[1]
      this.state.acceptWebSocket(server)
      this.sockets.add(server)
      server.send(JSON.stringify({ type: 'connected' }))
      return new Response(null, { status: 101, webSocket: client })
    }
    if (request.method === 'POST') {
      const body = await request.json().catch(() => null)
      if (body?.type === 'broadcast' && body.message) this.broadcast(body.message)
      return Response.json({ ok: true })
    }
    return new Response('Not found', { status: 404 })
  }

  broadcast(message) {
    const payload = JSON.stringify(message)
    for (const socket of [...this.sockets]) {
      try {
        socket.send(payload)
      } catch {
        this.sockets.delete(socket)
      }
    }
  }

  async webSocketMessage(socket, raw) {
    if (typeof raw !== 'string') return
    if (raw.trim() === 'ping') {
      socket.send('pong')
      return
    }
    try {
      const message = JSON.parse(raw)
      if (message?.type === 'ping') {
        socket.send(JSON.stringify({ type: 'pong', at: message.at ?? null }))
      }
    } catch {
      // Ignore non-JSON client frames.
    }
  }

  async webSocketClose(socket) {
    this.sockets.delete(socket)
  }

  async webSocketError(socket) {
    this.sockets.delete(socket)
  }
}

/* global WebSocketPair */
// Durable Object websocket rooms. Rooms are ephemeral (no persisted state):
// REST handlers issue short-lived tickets and POST broadcasts to the room.
// Polling remains the durable fallback for clients that cannot hold a socket.

import { env } from 'cloudflare:workers'

const envVars = env as unknown as { PK_REALTIME?: RealtimeBinding; CORS_ORIGIN?: string }

const normalizeOrigin = (value: unknown): string => String(value ?? '').trim().replace(/\/$/, '')

interface RealtimeStub {
  fetch(url: string, init?: RequestInit): Promise<unknown>
}

interface RealtimeBinding {
  idFromName(name: string): unknown
  get(id: unknown): RealtimeStub
}

interface RoomSocket {
  send(data: string): void
}

// The slice of DurableObjectState these rooms touch; typed structurally so the
// module does not depend on the workers-types generic parameters.
export interface RoomState {
  acceptWebSocket(socket: RoomSocket): void
  getWebSockets(): RoomSocket[]
}

// Called from REST handlers. Realtime is best-effort: a missing binding or a
// failed stub fetch never breaks the REST response.
export const broadcastRoom = (runtimeEnv: { PK_REALTIME?: RealtimeBinding } | undefined, room: string, message: unknown): void => {
  const binding = runtimeEnv?.PK_REALTIME ?? envVars?.PK_REALTIME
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

export const originAllowed = (request: Request, runtimeEnv: { CORS_ORIGIN?: string }): boolean => {
  const origin = normalizeOrigin(request.headers.get('Origin'))
  if (!origin) return true
  const allowed = new Set(
    String(runtimeEnv.CORS_ORIGIN ?? envVars?.CORS_ORIGIN ?? process.env.CORS_ORIGIN ?? '')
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
  state: RoomState

  sockets: Set<RoomSocket>

  constructor(state: RoomState) {
    this.state = state
    this.sockets = new Set()
    const restored = typeof state.getWebSockets === 'function' ? state.getWebSockets() : []
    for (const socket of restored) this.sockets.add(socket)
  }

  async fetch(request: Request): Promise<Response> {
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
      const body = (await request.json().catch(() => null)) as { type?: string; message?: unknown } | null
      if (body?.type === 'broadcast' && body.message) this.broadcast(body.message)
      return Response.json({ ok: true })
    }
    return new Response('Not found', { status: 404 })
  }

  broadcast(message: unknown): void {
    const payload = JSON.stringify(message)
    for (const socket of [...this.sockets]) {
      try {
        socket.send(payload)
      } catch {
        this.sockets.delete(socket)
      }
    }
  }

  async webSocketMessage(socket: RoomSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string') return
    if (raw.trim() === 'ping') {
      socket.send('pong')
      return
    }
    try {
      const message = JSON.parse(raw) as { type?: string; at?: unknown } | null
      if (message?.type === 'ping') {
        socket.send(JSON.stringify({ type: 'pong', at: message.at ?? null }))
      }
    } catch {
      // Ignore non-JSON client frames.
    }
  }

  async webSocketClose(socket: RoomSocket): Promise<void> {
    this.sockets.delete(socket)
  }

  async webSocketError(socket: RoomSocket): Promise<void> {
    this.sockets.delete(socket)
  }
}

// Local dev API server (run with `node --import tsx scripts/dev-api.mjs`).
//
// Wrangler dev has no Hyperdrive pool locally: a fresh pg Client per request
// pays a full TLS handshake to Neon (about a second for every API call, even
// /api/health). This server runs the same Express app in plain Node, so the
// pg Pool reuses connections. Production still uses the Worker (server/worker.ts).
//
// Local dev also keeps working for realtime: WebSocket rooms live in this
// process, backed by the same ticket check and the PK_REALTIME-shaped binding.

import { readFileSync, existsSync } from "node:fs"
import http from "node:http"
import { register } from "node:module"
import { resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { WebSocketServer } from "ws"

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)))

// Parse a simple KEY=VALUE env file (comments and quoted values supported).
const parseEnvFile = (file) => {
  if (!existsSync(file)) return {}
  const out = {}
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    out[key] = value
  }
  return out
}

// Strip // and /* */ comments from JSONC without touching string contents.
const stripJsonComments = (text) => {
  let out = ""
  let inString = false
  let escaped = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inString) {
      out += ch
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
      continue
    }
    if (ch === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i += 1
      out += "\n"
      continue
    }
    if (ch === "/" && text[i + 1] === "*") {
      i += 2
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i += 1
      i += 1
      continue
    }
    out += ch
  }
  return out
}

const wranglerConfig = JSON.parse(stripJsonComments(readFileSync(resolve(ROOT, "server/wrangler.jsonc"), "utf8")))
// Same precedence as local wrangler: config vars, then .env, then .dev.vars.
Object.assign(process.env, wranglerConfig.vars || {})
Object.assign(process.env, parseEnvFile(resolve(ROOT, ".env")))
Object.assign(process.env, parseEnvFile(resolve(ROOT, "server/.dev.vars")))
// The Node pool reads DATABASE_URL / DATABASE_URL_UNPOOLED; fall back to the
// local Hyperdrive connection string when only that one is configured.
if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_UNPOOLED) {
  const local = process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE
  if (local) process.env.DATABASE_URL = local
}

// In-process realtime rooms: the same binding shape server/realtime.ts expects.
const rooms = new Map()
const realtimeBinding = {
  idFromName(name) {
    return name
  },
  get(room) {
    return {
      async fetch(_url, init) {
        let body = null
        try {
          body = init?.body ? JSON.parse(String(init.body)) : null
        } catch {
          body = null
        }
        if (body?.type === "broadcast" && body.message) {
          const payload = JSON.stringify(body.message)
          for (const socket of [...(rooms.get(room) || [])]) {
            try {
              socket.send(payload)
            } catch {
              rooms.get(room)?.delete(socket)
            }
          }
        }
        return new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json" },
        })
      },
    }
  },
}

globalThis.__CLOUDFLARE_ENV__ = { ...process.env, PK_REALTIME: realtimeBinding }

// Map cloudflare:workers to the stub before loading the API modules.
register("./cf-workers-loader.mjs", pathToFileURL(resolve(ROOT, "scripts/dev-api.mjs")).href)

const { createApp } = await import(pathToFileURL(resolve(ROOT, "server/app.ts")).href)
const { default: db } = await import(pathToFileURL(resolve(ROOT, "server/db.ts")).href)
const { originAllowed } = await import(pathToFileURL(resolve(ROOT, "server/realtime.ts")).href)

const REALTIME_ROOM_RE = /^(pk-user|pk|throw):[A-Za-z0-9_-]+$/
const app = createApp()
const server = http.createServer(app)
const wss = new WebSocketServer({ noServer: true })

const rejectUpgrade = (socket, status, reason) => {
  socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\n\r\n`)
  socket.destroy()
}

server.on("upgrade", async (req, socket, head) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1:8787"}`)
    if (url.pathname !== "/api/realtime") {
      socket.destroy()
      return
    }
    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue
      if (Array.isArray(value)) for (const item of value) headers.append(key, item)
      else headers.set(key, value)
    }
    if (!originAllowed(new Request(url, { headers }), { CORS_ORIGIN: process.env.CORS_ORIGIN })) {
      rejectUpgrade(socket, 403, "Forbidden")
      return
    }
    const room = url.searchParams.get("room") ?? ""
    const ticket = url.searchParams.get("ticket") ?? ""
    if (!REALTIME_ROOM_RE.test(room)) {
      rejectUpgrade(socket, 400, "Bad Request")
      return
    }
    if (!(await db.consumeRealtimeTicket(ticket, room))) {
      rejectUpgrade(socket, 401, "Unauthorized")
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      let set = rooms.get(room)
      if (!set) {
        set = new Set()
        rooms.set(room, set)
      }
      set.add(ws)
      const drop = () => {
        set.delete(ws)
        if (set.size === 0) rooms.delete(room)
      }
      ws.on("close", drop)
      ws.on("error", drop)
      ws.on("message", (raw) => {
        try {
          const message = JSON.parse(String(raw))
          if (message?.type === "ping") ws.send(JSON.stringify({ type: "pong", at: message.at ?? null }))
        } catch {
          // Ignore non-JSON client frames.
        }
      })
      try {
        ws.send(JSON.stringify({ type: "connected" }))
      } catch {
        // The client disconnected during the handshake.
      }
    })
  } catch {
    socket.destroy()
  }
})

server.on("error", (err) => {
  console.error("[api] server error:", err)
  process.exitCode = 1
})

const port = 8787
server.listen(port, "127.0.0.1", () => {
  console.log(`[api] local dev API on http://127.0.0.1:${port} (pooled pg connections)`)
})

const shutdown = async () => {
  server.close()
  try {
    const { closePool } = await import(pathToFileURL(resolve(ROOT, "server/pg.ts")).href)
    await closePool()
  } catch {
    // Best effort on exit.
  }
  process.exit(0)
}
process.on("SIGINT", shutdown)
process.on("SIGTERM", shutdown)

import { httpServerHandler } from 'cloudflare:node'
import { createApp } from './app.js'
import db from './db.js'
import { originAllowed } from './realtime.js'
import { MONTHLY_REPORT_CRON, runMonthlyReports } from './reporting.js'

// Durable Object classes must be exported from the Worker entry point.
export { RealtimeRoom } from './realtime.js'

const app = createApp()
app.listen(8787)
const httpHandler = httpServerHandler({ port: 8787 })

const REALTIME_ROOM_RE = /^(pk|throw):[A-Za-z0-9_-]+$/
const jsonError = (status, error) => new Response(
  JSON.stringify({ error }),
  { status, headers: { 'Content-Type': 'application/json' } },
)

export default {
  ...httpHandler,
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const upgrade = String(request.headers.get('Upgrade') ?? '').toLowerCase()
    if (url.pathname === '/api/realtime' && (upgrade === 'websocket' || request.headers.has('Sec-WebSocket-Key'))) {
      if (!originAllowed(request, env)) return jsonError(403, 'Origin not allowed')
      const room = url.searchParams.get('room') ?? ''
      const ticket = url.searchParams.get('ticket') ?? ''
      if (!REALTIME_ROOM_RE.test(room)) return jsonError(400, 'Invalid room')
      if (!(await db.consumeRealtimeTicket(ticket, room, env.DB))) {
        return jsonError(401, 'Invalid or expired realtime ticket')
      }
      const binding = env.PK_REALTIME
      if (!binding?.idFromName || !binding?.get) return jsonError(503, 'Realtime unavailable')
      return binding.get(binding.idFromName(room)).fetch(request)
    }
    return httpHandler.fetch(request, env, ctx)
  },
  // Weekly demo reset (cron in wrangler.jsonc, Mondays 03:00 UTC): delete
  // every registered user except the permanent QA account and their data from
  // the production DB. Local dev sets DEMO_RESET=off in .dev.vars so the local
  // DB is never wiped.
  async scheduled(controller, env) {
    // Two crons share this handler: the 1st-of-month report and the weekly
    // demo reset. Branch on controller.cron so neither can trigger the other.
    if (String(controller.cron ?? '') === MONTHLY_REPORT_CRON) {
      try {
        await runMonthlyReports(env, controller.scheduledTime)
      } catch (err) {
        console.error('Monthly report cron failed:', err)
      }
      return
    }
    if (String(env.DEMO_RESET ?? '').toLowerCase() === 'off') {
      console.log('Demo reset skipped (DEMO_RESET=off)')
      return
    }
    try {
      const { deletedUsers } = await db.resetDemoData()
      console.log(`Demo reset: cleared ${deletedUsers} user(s) at ${new Date(controller.scheduledTime).toISOString()}`)
    } catch (err) {
      console.error('Weekly demo reset failed:', err)
    }
  },
}

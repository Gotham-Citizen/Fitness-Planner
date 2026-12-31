// React
import { useEffect, useRef } from "react"

// Utils
import { getRealtimeTicket, realtimeWebSocketUrl } from "../lib/index"

/**
 * Subscribes to one Durable-Object room. The ticket is fetched immediately
 * before connecting so the WebSocket never carries the session cookie or a
 * long-lived token in its URL. Reconnects with capped exponential backoff;
 * callers are expected to refetch server state on every event.
 */
export const useRealtimeRoom = <E = unknown,>(
  room: string | null | undefined,
  onEvent: (event: E) => void,
  enabled = true,
): void => {
  const handlerRef = useRef(onEvent)

  useEffect(() => {
    handlerRef.current = onEvent
  }, [onEvent])

  useEffect(() => {
    if (!enabled || !room || typeof WebSocket === "undefined") return undefined
    let cancelled = false
    let socket: WebSocket | null = null
    let timer: number | null = null
    let attempts = 0

    const scheduleReconnect = () => {
      if (cancelled) return
      attempts += 1
      const delay = Math.min(15000, 1000 * 2 ** Math.min(attempts, 4))
      timer = window.setTimeout(connect, delay)
    }

    const connect = async () => {
      try {
        const data = await getRealtimeTicket(room)
        if (cancelled || !data?.ticket) return
        socket = new WebSocket(realtimeWebSocketUrl(room, data.ticket))
        socket.addEventListener("open", () => { attempts = 0 })
        socket.addEventListener("message", (event) => {
          try {
            handlerRef.current?.(JSON.parse(event.data))
          } catch {
            // Ignore malformed frames; the REST state remains authoritative.
          }
        })
        socket.addEventListener("close", scheduleReconnect)
        socket.addEventListener("error", () => socket?.close())
      } catch {
        scheduleReconnect()
      }
    }

    connect()
    return () => {
      cancelled = true
      if (timer != null) window.clearTimeout(timer)
      if (socket && socket.readyState <= WebSocket.OPEN) socket.close()
    }
  }, [room, enabled])
}

import type { Event } from './cricket.ts'

type Feed = {
  open: (since: number) => WebSocket
  message: (event: Event, received: number) => void
  close: (code: number) => void
  error?: (event: globalThis.Event) => void
  renewal?: (status: 'ready' | 'failed' | 'overlap', seq: number) => void
}

export function openFeed(
  since: number,
  handlers: Feed,
  lifetime = () => 225000 + Math.random() * 35000,
) {
  let active = handlers.open(since)
  let pending: WebSocket | undefined
  let expiry: ReturnType<typeof setTimeout>
  let deadline: ReturnType<typeof setTimeout>
  let cursor = since
  let renewAt = Infinity
  let stopped = false

  function cancelPending() {
    clearTimeout(deadline)
    const socket = pending
    pending = undefined
    socket?.close()
  }

  function schedule(delay: number) {
    clearTimeout(expiry)
    renewAt = Date.now() + delay
    expiry = setTimeout(renew, delay + 15000)
  }

  function renew() {
    if (stopped || pending || active.readyState !== 1) return
    const expected = cursor
    clearTimeout(expiry)
    function retry(status: 'failed' | 'overlap') {
      cancelPending()
      handlers.renewal?.(status, expected)
      schedule(1000)
    }
    try {
      const candidate = handlers.open(expected)
      pending = candidate
      deadline = setTimeout(() => retry('failed'), 6000)
      candidate.onerror = () => {}
      candidate.onclose = () => {
        if (pending === candidate) retry('failed')
      }
      candidate.onmessage = ({ data }) => {
        if (pending !== candidate) return
        let marker: Event
        try {
          marker = JSON.parse(data)
        } catch {
          return retry('failed')
        }
        if (marker.type === 'ball') return retry('overlap')
        if (marker.type !== 'replay-complete' || marker.cutoff !== expected || cursor !== expected)
          return retry('failed')
        clearTimeout(deadline)
        pending = undefined
        const previous = active
        active = candidate
        listen(active)
        schedule(lifetime())
        previous.close(1000, 'Renewed')
        handlers.renewal?.('ready', cursor)
      }
    } catch {
      retry('failed')
    }
  }

  function listen(socket: WebSocket) {
    socket.onerror = (error) => {
      if (active === socket && !stopped) handlers.error?.(error)
    }
    socket.onclose = ({ code }) => {
      if (active !== socket || stopped) return
      stopped = true
      clearTimeout(expiry)
      cancelPending()
      handlers.close(code)
    }
    socket.onmessage = ({ data }) => {
      if (active !== socket || stopped) return
      const received = Date.now()
      let item: Event
      try {
        item = JSON.parse(data)
      } catch {
        socket.close(4000, 'Invalid frame')
        return
      }
      if (item.type === 'replay-complete') schedule(lifetime())
      if (item.type === 'ball') cursor = item.seq
      handlers.message(item, received)
      if (item.type === 'ball' && received >= renewAt) renew()
    }
  }

  listen(active)
  return {
    get socket() {
      return active
    },
    close() {
      stopped = true
      clearTimeout(expiry)
      cancelPending()
      active.close()
    },
  }
}

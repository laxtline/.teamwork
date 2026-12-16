import { useEffect, useRef, useCallback, useEffectEvent, useState } from 'react'
import { useAuth } from './useAuth'
import { WebSocketEvent } from '@/types'

interface UseWebSocketOptions {
  teamId?: string
  projectId?: string
  onTaskCreated?: (data: any) => void
  onTaskMoved?: (data: any) => void
  onTaskUpdated?: (data: any) => void
  onTaskDeleted?: (data: any) => void
  onCommentCreated?: (data: any) => void
  onCommentUpdated?: (data: any) => void
  onCommentDeleted?: (data: any) => void
  onUserJoined?: (data: any) => void
  onUserLeft?: (data: any) => void
  onPresenceUpdate?: (data: any) => void
}

export function useWebSocket({
  teamId,
  projectId,
  onTaskCreated,
  onTaskMoved,
  onTaskUpdated,
  onTaskDeleted,
  onCommentCreated,
  onCommentUpdated,
  onCommentDeleted,
  onUserJoined,
  onUserLeft,
  onPresenceUpdate,
}: UseWebSocketOptions) {
  const { accessToken, isAuthenticated } = useAuth()
  const wsRef = useRef<WebSocket | null>(null)
  const [connectedSocket, setConnectedSocket] = useState<WebSocket | null>(null)

  const handleMessage = useEffectEvent((message: WebSocketEvent) => {
    switch (message.event) {
      case 'task:created':
        onTaskCreated?.(message.data)
        break
      case 'task:moved':
        onTaskMoved?.(message.data)
        break
      case 'task:updated':
        onTaskUpdated?.(message.data)
        break
      case 'task:deleted':
        onTaskDeleted?.(message.data)
        break
      case 'comment:created':
        onCommentCreated?.(message.data)
        break
      case 'comment:updated':
        onCommentUpdated?.(message.data)
        break
      case 'comment:deleted':
        onCommentDeleted?.(message.data)
        break
      case 'user:joined':
        onUserJoined?.(message.data)
        break
      case 'user:left':
        onUserLeft?.(message.data)
        break
      case 'presence:update':
        onPresenceUpdate?.(message.data)
        break
      case 'pong':
        break
      default:
        break
    }
  })

  useEffect(() => {
    if (!isAuthenticated || !accessToken || (!projectId && !teamId)) return
    const base = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000'
    const room = projectId ? '/projects/' + projectId : '/' + teamId
    let attempts = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false

    function connect() {
      const socket = new WebSocket(base + '/api/v1/ws' + room, ['teampulse', 'bearer.' + accessToken])
      wsRef.current = socket
      socket.onopen = () => {
        attempts = 0
        setConnectedSocket(socket)
      }
      socket.onmessage = (event) => {
        try {
          handleMessage(JSON.parse(event.data))
        } catch {
          // Ignore messages we can't parse so the connection stays open.
        }
      }
      socket.onclose = (event) => {
        setConnectedSocket((current) => current === socket ? null : current)
        if (!stopped && event.code !== 1008 && attempts < 5) {
          timer = setTimeout(connect, 1000 * 2 ** attempts)
          attempts += 1
        }
      }
    }

    connect()
    return () => {
      stopped = true
      clearTimeout(timer)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [isAuthenticated, accessToken, projectId, teamId])

  const send = useCallback((event: string, data: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event, data }))
    }
  }, [])

  const setPresence = useCallback((status: 'online' | 'away' | 'busy') => {
    send('presence:set', { status })
  }, [send])

  const ping = useCallback(() => {
    send('ping', { timestamp: Date.now() })
  }, [send])

  return { isConnected: Boolean(isAuthenticated && connectedSocket), send, setPresence, ping }
}

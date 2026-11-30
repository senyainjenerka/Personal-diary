import { useCallback, useEffect, useRef, useState } from 'react'
import { disconnectDiarySocket, getDiarySocket } from '../socket.js'

const entryNotifications = {
  'entry:created': 'В другой вкладке создана новая запись',
  'entry:updated': 'Запись обновлена в другой вкладке',
  'entry:deleted': 'Запись удалена в другой вкладке',
  'entry:restored': 'Запись восстановлена из корзины',
}

export default function useDiarySocket(onDiaryChanged) {
  const [status, setStatus] = useState(() => (
    window.localStorage.getItem('token') ? 'reconnecting' : 'disconnected'
  ))
  const [activeSessions, setActiveSessions] = useState(1)
  const [notifications, setNotifications] = useState([])
  const onDiaryChangedRef = useRef(onDiaryChanged)
  const notificationIdRef = useRef(0)
  const notificationTimersRef = useRef(new Set())

  useEffect(() => {
    onDiaryChangedRef.current = onDiaryChanged
  }, [onDiaryChanged])

  const notify = useCallback((message) => {
    const id = notificationIdRef.current + 1
    notificationIdRef.current = id
    setNotifications((previous) => [...previous, { id, message }].slice(-3))
    const timer = window.setTimeout(() => {
      setNotifications((previous) => previous.filter((notification) => notification.id !== id))
      notificationTimersRef.current.delete(timer)
    }, 4000)
    notificationTimersRef.current.add(timer)
  }, [])

  useEffect(() => {
    const socket = getDiarySocket()
    if (!socket) return undefined

    const notificationTimers = notificationTimersRef.current
    let hasConnected = false

    const onConnect = () => {
      setStatus('connected')
      if (hasConnected) onDiaryChangedRef.current?.()
      hasConnected = true
    }
    const onDisconnect = (reason) => {
      setStatus(socket.active && reason !== 'io server disconnect' ? 'reconnecting' : 'disconnected')
    }
    const onConnectError = (error) => {
      if (/authentication required|authentication failed/i.test(error.message)) {
        setStatus('disconnected')
        socket.disconnect()
        return
      }
      setStatus('reconnecting')
    }
    const onReconnectAttempt = () => setStatus('reconnecting')
    const onSessionCount = ({ count }) => setActiveSessions(count)
    const onSessionConnected = ({ count }) => {
      setActiveSessions(count)
      notify('Подключена другая сессия дневника')
    }
    const onSessionDisconnected = ({ count }) => {
      setActiveSessions(count)
      notify('Другая сессия дневника отключилась')
    }
    const onEntryChange = (event) => {
      const message = entryNotifications[event]
      return (payload) => {
        if (!payload || payload.entryId === undefined) return
        notify(message)
        onDiaryChangedRef.current?.()
      }
    }
    const entryListeners = Object.keys(entryNotifications).map((event) => {
      const listener = onEntryChange(event)
      socket.on(event, listener)
      return [event, listener]
    })

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)
    socket.on('session:count', onSessionCount)
    socket.on('session:connected', onSessionConnected)
    socket.on('session:disconnected', onSessionDisconnected)
    socket.io.on('reconnect_attempt', onReconnectAttempt)

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
      socket.off('session:count', onSessionCount)
      socket.off('session:connected', onSessionConnected)
      socket.off('session:disconnected', onSessionDisconnected)
      socket.io.off('reconnect_attempt', onReconnectAttempt)
      entryListeners.forEach(([event, listener]) => socket.off(event, listener))
      notificationTimers.forEach((timer) => window.clearTimeout(timer))
      notificationTimers.clear()
      disconnectDiarySocket()
    }
  }, [notify])

  return { status, activeSessions, notifications }
}

import { io } from 'socket.io-client'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const socketOrigin = new URL(apiUrl, window.location.origin).origin

let diarySocket = null
let socketToken = null

export function getDiarySocket() {
  const token = window.localStorage.getItem('token')
  if (!token) return null

  if (diarySocket && token !== socketToken) {
    diarySocket.disconnect()
    diarySocket = null
  }

  if (!diarySocket) {
    diarySocket = io(socketOrigin, {
      autoConnect: false,
      auth: { token },
      reconnection: true,
    })
    socketToken = token
  }

  if (!diarySocket.active) diarySocket.connect()
  return diarySocket
}

export function getDiarySocketId() {
  return diarySocket?.id
}

export function disconnectDiarySocket() {
  diarySocket?.disconnect()
  diarySocket = null
  socketToken = null
}

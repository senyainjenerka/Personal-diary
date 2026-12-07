import axios from 'axios'
import { disconnectDiarySocket, getDiarySocketId } from './socket.js'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  timeout: 10000,
})

api.interceptors.request.use((config) => {
  const token = window.localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  const socketId = getDiarySocketId()
  if (socketId) config.headers['X-Diary-Socket-Id'] = socketId
  return config
})

let unauthorizedHandler = () => {}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url ?? ''
    if (
      error.response?.status === 401 &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/register')
    ) {
      window.localStorage.removeItem('token')
      disconnectDiarySocket()
      unauthorizedHandler()
    }
    return Promise.reject(error)
  },
)

export function toClient(data) {
  if (!data) return null
  return {
    ...data,
    tags: data.tags ? data.tags.map((tag) => tag.name) : [],
    photos: data.photos ? data.photos.map((photo) => photo.url) : [],
    mediaItems: data.mediaItems ?? [],
  }
}

function toServer(data) {
  const payload = { ...data }
  if (payload.tags) payload.tags = payload.tags.filter((tag) => tag.trim() !== '')
  if (payload.photos) payload.photos = payload.photos.filter((photo) => photo.trim() !== '')
  Object.keys(payload).forEach((key) => {
    if (payload[key] === null && key !== 'diaryId') delete payload[key]
  })
  return payload
}

export function getErrorMessage(error) {
  if (!error.response) {
    if (error.code === 'ECONNABORTED') return 'Истекло время ожидания ответа сервера.'
    if (error.code === 'ERR_CANCELED' || error.name === 'CanceledError') return 'Запрос отменён.'
    if (error.code === 'ERR_NETWORK' || error.request || /network|fetch/i.test(error.message || '')) {
      return 'Не удалось связаться с сервером. Проверьте, что backend запущен и доступен.'
    }
    return error.message || 'Не удалось получить ответ от сервера.'
  }

  const { status, data } = error.response
  const message = data?.error ?? ''
  if (status === 400) {
    if (message === 'Password must be at least 6 characters') return 'Пароль должен содержать не менее 6 символов.'
    if (data?.code === 'INVALID_VERIFICATION_CODE') return 'Неверный код подтверждения. Проверьте код и попробуйте ещё раз.'
    if (data?.code === 'VERIFICATION_CODE_EXPIRED') return 'Срок действия кода истёк. Запросите новый код.'
    if (message.includes('Invalid email or password')) return 'Неверный email или пароль.'
    if (message.includes('Email is already registered')) return 'Этот email уже зарегистрирован.'
    if (message === 'Email must be valid') return 'Введите корректный email.'
    if (message === 'Email is unchanged') return 'Это уже ваш текущий email.'
    if (message.includes('Field "title"')) return 'Поле «Название» обязательно для заполнения.'
    return message || 'Проверьте введённые данные.'
  }
  if (status === 401) return 'Неверный email или пароль. Войдите снова.'
  if (status === 403 && data?.code === 'EMAIL_NOT_VERIFIED') return 'Подтвердите email, чтобы войти в дневник.'
  if (status === 403 && message === 'Current password is incorrect') return 'Неверный текущий пароль.'
  if (status === 409 && message === 'Email is already registered') return 'Этот email уже используется.'
  if (status === 429 && data?.code === 'VERIFICATION_CODE_RATE_LIMITED') {
    return `Новый код можно запросить через ${data.retryAfter ?? 60} сек.`
  }
  if (status === 404) {
    if (message === 'User not found') return 'Аккаунт с таким email не найден.'
    return 'Запись не найдена.'
  }
  if (status === 423) {
    const match = message.match(/Try again after (.+)/)
    if (match) {
      const time = new Date(match[1])
      return `Вход временно заблокирован до ${time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
    }
    return 'Вход временно заблокирован.'
  }
  if (status >= 500) return message || 'Ошибка сервера. Попробуйте позже.'
  return message || 'Произошла неизвестная ошибка.'
}

export async function withRetry(operation, { retries = 3, baseDelay = 500 } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation()
    } catch (error) {
      if (error.code === 'ERR_CANCELED') throw error
      const retryable = !error.response || error.response.status >= 500
      if (!retryable || attempt >= retries - 1) throw error
      await new Promise((resolve) => window.setTimeout(resolve, baseDelay * (2 ** attempt)))
    }
  }
}

export const register = (email, password) => api.post('/auth/register', { email, password })
export const verifyEmail = (email, code) => api.post('/auth/verify-email', { email, code })
export const resendVerificationCode = (email) => api.post('/auth/resend-code', { email })
export const login = (email, password) => api.post('/auth/login', { email, password })
export const fetchProfile = () => api.get('/profile')
export const updateProfileEmail = (email, currentPassword) => api.patch('/profile/email', { email, currentPassword })
export const verifyProfileEmail = (code) => api.post('/profile/email/verify', { code })
export const resendProfileEmailCode = () => api.post('/profile/email/resend-code')
export const requestTelegramLink = () => api.post('/profile/telegram/link').then((response) => response.data)
export const fetchQuestion = () => api.get('/telegram/question').then((response) => response.data)
export const fetchDiaries = (archived = false) => api.get('/diaries', {
  params: archived ? { archived: 'true' } : {},
}).then((response) => response.data)
export const createDiary = (data) => api.post('/diaries', data).then((response) => response.data)
export const updateDiary = (id, data) => api.patch(`/diaries/${id}`, data).then((response) => response.data)
export const deleteDiary = (id) => api.delete(`/diaries/${id}`)
export const fetchActivity = () => api.get('/activity').then((response) => response.data)
export const searchMedia = (type, query) => api.get('/media/search', {
  params: { type, q: query },
}).then((response) => response.data)
export const getMediaLibrary = (type = '') => api.get('/media/library', {
  params: type ? { type } : {},
}).then((response) => response.data)

export function fetchEntries(params, signal) {
  return withRetry(() => api.get('/entries', { params, signal })).then((response) => ({
    data: response.data.map(toClient),
    total: Number.parseInt(response.headers['x-total-count'], 10) || response.data.length,
  }))
}

export const fetchEntryById = (id) => api.get(`/entries/${id}`).then((response) => toClient(response.data))

export const fetchStats = (date, month) => api.get('/entries/stats', {
  params: { ...(date ? { date } : {}), ...(month ? { month } : {}) },
}).then((response) => response.data)
export const createEntry = (data) => api.post('/entries', toServer(data)).then((response) => toClient(response.data))
export const updateEntry = (id, data) => api.put(`/entries/${id}`, toServer(data)).then((response) => toClient(response.data))
export const deleteEntry = (id) => api.delete(`/entries/${id}`)
export const fetchTrash = () => api.get('/entries/trash').then((response) => response.data.map(toClient))
export const restoreEntry = (id) => api.post(`/entries/${id}/restore`).then((response) => toClient(response.data))
export const permanentlyDeleteEntry = (id) => api.delete(`/entries/${id}/force`)
export const toggleBookmark = (id) => api.patch(`/entries/${id}/bookmark`).then((response) => toClient(response.data))
export const fetchRevisions = (id) => api.get(`/entries/${id}/revisions`).then((response) => response.data)
export const restoreRevision = (id, revisionId) => api.post(`/entries/${id}/revisions/${revisionId}/restore`).then((response) => toClient(response.data))
export const fetchMindMap = () => api.get('/entries/map').then((response) => response.data)
export const fetchDigest = (period = 'week') => api.get('/entries/digest', { params: { period } }).then((response) => response.data)
export const fetchExportEntries = (params) => api.get('/entries/export', { params }).then((response) => response.data.map(toClient))
export const getRandomEntry = (excludeId, signal) => api.get('/entries/random', {
  params: excludeId ? { exclude: excludeId } : {},
  signal,
}).then((response) => toClient(response.data))

export function uploadPhotos(files, onProgress, signal) {
  const formData = new FormData()
  files.forEach((file) => formData.append('photos', file))
  return api.post('/uploads', formData, {
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded * 100) / event.total))
      }
    },
    signal,
  }).then((response) => response.data.urls)
}

export function fileUrl(filePath) {
  if (filePath.startsWith('http')) return filePath
  return `${api.defaults.baseURL.replace(/\/$/, '')}${filePath}`
}

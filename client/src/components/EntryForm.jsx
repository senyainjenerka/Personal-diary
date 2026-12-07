import { useEffect, useRef, useState } from 'react'
import { getErrorMessage, uploadPhotos } from '../api.js'
import useDebounce from '../hooks/useDebounce.js'
import { readJSON, removeItem, writeJSON } from '../utils/storage.js'
import { getEntryDateLimits } from '../utils/entryDateLimits.js'
import MediaPicker from './MediaPicker.jsx'

const moods = [
  ['happy', 'Радостное'],
  ['calm', 'Спокойное'],
  ['neutral', 'Нейтральное'],
  ['focused', 'Сосредоточенное'],
  ['excited', 'Воодушевлённое'],
  ['tired', 'Усталое'],
  ['sad', 'Грустное'],
]

function getToday() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function createEmptyForm(prompt = '', initialTags = '') {
  return {
    title: prompt,
    content: '',
    date: getToday(),
    mood: '',
    location: '',
    isPrivate: true,
    tags: initialTags,
    diaryId: '',
  }
}

function splitValues(value) {
  return [...new Set(
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )]
}

function normalizeTags(value) {
  const seen = new Set()
  return splitValues(value).filter((tag) => {
    const normalized = tag.toLocaleLowerCase('ru-RU')
    if (seen.has(normalized)) return false
    seen.add(normalized)
    return true
  })
}

function getInitialForm(entry, prompt, initialTags) {
  if (entry) {
    return {
      title: entry.title,
      content: entry.content,
      date: entry.date,
      mood: entry.mood ?? '',
      location: entry.location ?? '',
      isPrivate: entry.isPrivate,
      tags: entry.tags.join(', '),
      diaryId: entry.diaryId ? String(entry.diaryId) : '',
    }
  }

  if (prompt || initialTags) return createEmptyForm(prompt, initialTags)

  const savedDraft = readJSON('diary:draft', null)
  if (!savedDraft || typeof savedDraft !== 'object' || Array.isArray(savedDraft)) {
    return createEmptyForm(prompt, initialTags)
  }
  const draft = { ...savedDraft }
  delete draft.photos
  return { ...createEmptyForm(prompt), ...draft }
}

function EntryForm({ entry, diaries = [], prompt = '', initialTags = '', onSave, onCancel }) {
  const [form, setForm] = useState(() => getInitialForm(entry, prompt, initialTags))
  const [error, setError] = useState('')
  const [selectedFiles, setSelectedFiles] = useState([])
  const [existingPhotos, setExistingPhotos] = useState(() => entry?.photos ?? [])
  const [mediaItems, setMediaItems] = useState(() => entry?.mediaItems ?? [])
  const fileInputRef = useRef(null)
  const [uploadProgress, setUploadProgress] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const isQuestionAnswer = Boolean(prompt || initialTags)
  const dateLimits = getEntryDateLimits()
  const debouncedDraft = useDebounce(form, 500)
  const isDraftPending = JSON.stringify(form) !== JSON.stringify(debouncedDraft)

  
  useEffect(() => {
    if (entry || isQuestionAnswer) return
    const isEmpty =
      !formHasContent(debouncedDraft) &&
      debouncedDraft.date === getToday() &&
      debouncedDraft.isPrivate === true

    if (isEmpty) {
      removeItem('diary:draft')
    } else {
      writeJSON('diary:draft', debouncedDraft)
    }
  }, [debouncedDraft, entry, isQuestionAnswer])

  function updateField(event) {
    const { name, value, type, checked } = event.target
    setForm((previousForm) => ({
      ...previousForm,
      [name]: type === 'checkbox' ? checked : value,
    }))
    if (error) setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const title = form.title.trim()
    const content = form.content.trim()
    if (mediaItems.length === 0 && (!title || !content)) {
      setError('Без заголовка и текста запись не получится.')
      return
    }
    if (form.date !== entry?.date && (form.date < dateLimits.min || form.date > dateLimits.max)) {
      setError(`Выберите дату от ${dateLimits.min} до сегодняшнего дня.`)
      return
    }

    setIsSaving(true)
    setError('')
    try {
      const uploadedPhotos = selectedFiles.length
        ? await uploadPhotos(selectedFiles, setUploadProgress)
        : []
      const payload = {
        ...(entry ? { id: entry.id } : {}),
        title,
        content,
        date: form.date,
        mood: form.mood,
        location: form.location.trim(),
        isPrivate: form.isPrivate,
        tags: normalizeTags(form.tags),
        diaryId: form.diaryId ? Number(form.diaryId) : null,
        mediaItems,
      }
      if (!entry || selectedFiles.length > 0 || existingPhotos.length !== entry.photos.length) {
        payload.photos = [...existingPhotos, ...uploadedPhotos]
      }
      await onSave(payload)
      removeItem('diary:draft')
      setForm(createEmptyForm())
      setSelectedFiles([])
      setMediaItems([])
      if (fileInputRef.current) fileInputRef.current.value = ''
      setExistingPhotos([])
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    } finally {
      setIsSaving(false)
      setUploadProgress(null)
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && entry) {
      event.preventDefault()
      onCancel()
      return
    }

    const isSingleLineField =
      event.target instanceof HTMLInputElement &&
      event.target.type !== 'checkbox'
    const submitsTextarea =
      event.target instanceof HTMLTextAreaElement &&
      event.key === 'Enter' &&
      (event.ctrlKey || event.metaKey)

    if (event.key === 'Enter' && (isSingleLineField || submitsTextarea)) {
      event.preventDefault()
      event.currentTarget.requestSubmit()
    }
  }

  const showDraftStatus = !entry && !isQuestionAnswer

  return (
    <form className="entry-form" onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
      <div className="field field-wide">
        <label htmlFor="entry-title">{mediaItems.length > 0 ? 'Заголовок (необязательно для медиа-отметки)' : 'Заголовок *'}</label>
        <input
          id="entry-title"
          name="title"
          value={form.title}
          onChange={updateField}
          placeholder="Как назовём этот день?"
          autoComplete="off"
        />
      </div>
      <div className="field">
        <label htmlFor="entry-date">Дата</label>
        <input
          id="entry-date"
          name="date"
          type="date"
          min={dateLimits.min}
          max={dateLimits.max}
          value={form.date}
          onChange={updateField}
        />
        <span className="field-hint">Можно выбрать сегодня или дату за последние 10 лет.</span>
      </div>
      <div className="field field-wide">
        <label htmlFor="entry-content">{mediaItems.length > 0 ? 'Текст (необязательно для медиа-отметки)' : 'Текст записи *'}</label>
        <textarea
          id="entry-content"
          name="content"
          value={form.content}
          onChange={updateField}
          placeholder="Что сегодня было…"
          rows="5"
        />
      </div>
      <div className="field">
        <label htmlFor="entry-mood">Настроение</label>
        <select id="entry-mood" name="mood" value={form.mood} onChange={updateField}>
          <option value="">Не выбрано</option>
          {moods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="entry-diary">Дневник</label>
        <select id="entry-diary" name="diaryId" value={form.diaryId} onChange={updateField}>
          <option value="">Без дневника</option>
          {diaries.map((diary) => (
            <option value={diary.id} key={diary.id}>{diary.icon} {diary.name}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="entry-location">Место</label>
        <input
          id="entry-location"
          name="location"
          value={form.location}
          onChange={updateField}
          placeholder="Например, парк"
          autoComplete="off"
        />
      </div>
      <div className="field field-wide">
        <label htmlFor="entry-tags">Теги через запятую</label>
        <input
          id="entry-tags"
          name="tags"
          value={form.tags}
          onChange={updateField}
          placeholder="личное, отдых"
          autoComplete="off"
        />
      </div>
      <div className="field field-wide">
        <label htmlFor="entry-photo-files">Загрузить фото (до 10 файлов, 5 МБ каждый)</label>
        <input
          ref={fileInputRef}
          id="entry-photo-files"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            if (
              files.length + existingPhotos.length > 10 ||
              files.some((file) => file.size > 5 * 1024 * 1024)
            ) {
              setError('Можно выбрать не более 10 изображений размером до 5 МБ каждое.')
              event.target.value = ''
              return
            }
            setSelectedFiles(files)
            setError('')
          }}
        />
        {existingPhotos.length > 0 && (
          <div className="selected-photo-list" aria-label="Добавленные фотографии">
            {existingPhotos.map((photo) => (
              <span className="selected-photo" key={photo}>
                {photo.split('/').pop()}
                <button
                  className="text-button"
                  type="button"
                  onClick={() => setExistingPhotos((photos) => photos.filter((item) => item !== photo))}
                  aria-label={`Убрать фото ${photo.split('/').pop()}`}
                >
                  Убрать
                </button>
              </span>
            ))}
          </div>
        )}
        {selectedFiles.length > 0 && (
          <span className="field-hint">
            Выбрано файлов: {selectedFiles.length}
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setSelectedFiles([])
                if (fileInputRef.current) fileInputRef.current.value = ''
              }}
            >
              Очистить
            </button>
          </span>
        )}
        {uploadProgress !== null && <span className="field-hint" role="status">Загрузка: {uploadProgress}%</span>}
      </div>
      <MediaPicker items={mediaItems} onChange={setMediaItems} />
      <div className="checkbox-field field-wide">
        <input
          id="entry-private"
          name="isPrivate"
          type="checkbox"
          checked={form.isPrivate}
          onChange={updateField}
        />
        <label htmlFor="entry-private">Приватная запись</label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {showDraftStatus && (
        <p className="draft-status" aria-live="polite">
          <span className={`draft-indicator${isDraftPending ? ' pending' : ''}`} />
          {isDraftPending ? 'Черновик пишется…' : 'Черновик сохранён'}
        </p>
      )}
      <div className="form-actions">
        <button className="button button-primary" type="submit" disabled={isSaving}>
        {isSaving ? 'Сохраняю…' : entry ? 'Сохранить' : 'Записать'}
        </button>
        {entry && (
          <button className="button button-secondary" type="button" onClick={onCancel}>
            Отмена
          </button>
        )}
      </div>
    </form>
  )
}

function formHasContent(form) {
  return Boolean(
    form.title.trim() ||
    form.content.trim() ||
    form.mood ||
    form.location.trim() ||
    form.tags.trim(),
  )
}

export default EntryForm

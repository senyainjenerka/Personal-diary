import { useEffect, useState } from 'react'
import useDebounce from '../hooks/useDebounce.js'
import { getErrorMessage, searchMedia } from '../api.js'
import { getEntryDateLimits } from '../utils/entryDateLimits.js'
import { getMediaIcon } from '../utils/mediaDisplay.js'
import MediaAttachmentCard from './MediaAttachmentCard.jsx'

const mediaTypes = [
  ['movie', '🎬 Фильм'],
  ['book', '📚 Книга'],
  ['track', '🎵 Трек дня'],
]

function getToday() {
  const { max } = getEntryDateLimits()
  return max
}

function QuickMediaDialog({ diaries, onSave, onClose }) {
  const [type, setType] = useState('movie')
  const [query, setQuery] = useState('')
  const [searchState, setSearchState] = useState({ key: '', results: [], error: '' })
  const [selectedItem, setSelectedItem] = useState(null)
  const [date, setDate] = useState(getToday)
  const [rating, setRating] = useState(null)
  const [impression, setImpression] = useState('')
  const [diaryId, setDiaryId] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const debouncedQuery = useDebounce(query, 400)
  const dateLimits = getEntryDateLimits()
  const searchKey = `${type}:${debouncedQuery.trim()}`
  const isCurrentSearch = searchState.key === searchKey
  const results = isCurrentSearch ? searchState.results : []
  const searchError = isCurrentSearch ? searchState.error : ''
  const isSearching = query.trim().length >= 2 &&
    (debouncedQuery.trim() !== query.trim() || !isCurrentSearch)

  useEffect(() => {
    if (debouncedQuery.trim().length < 2 || debouncedQuery.trim() !== query.trim()) return undefined

    let isCurrent = true
    const key = `${type}:${debouncedQuery.trim()}`
    searchMedia(type, debouncedQuery.trim())
      .then((items) => {
        if (isCurrent) setSearchState({ key, results: items, error: '' })
      })
      .catch((requestError) => {
        if (isCurrent) setSearchState({
          key,
          results: [],
          error: getErrorMessage(requestError),
        })
      })
    return () => { isCurrent = false }
  }, [debouncedQuery, query, type])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function chooseItem(item) {
    setSelectedItem(item)
    setRating(null)
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    if (!selectedItem) {
      setError('Сначала выберите фильм, книгу или трек.')
      return
    }
    if (!rating) {
      setError('Поставьте оценку от 1 до 5 звёзд.')
      return
    }
    if (date < dateLimits.min || date > dateLimits.max) {
      setError(`Выберите дату от ${dateLimits.min} до сегодняшнего дня.`)
      return
    }

    setIsSaving(true)
    setError('')
    try {
      await onSave({
        title: '',
        content: impression.trim(),
        date,
        diaryId: diaryId ? Number(diaryId) : null,
        isPrivate: true,
        mediaItems: [{ ...selectedItem, rating }],
      })
      onClose()
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="random-entry-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="random-entry-dialog quick-media-dialog" role="dialog" aria-modal="true" aria-labelledby="quick-media-heading">
        <div className="random-entry-heading">
          <div>
            <span className="section-kicker">БЫСТРАЯ ОТМЕТКА</span>
            <h2 id="quick-media-heading">Что посмотрела, прочитала или слушала?</h2>
          </div>
          <button className="button button-secondary" type="button" onClick={onClose}>Закрыть</button>
        </div>

        <div className="quick-media-types" role="group" aria-label="Тип медиа">
          {mediaTypes.map(([value, label]) => (
            <button
              className={`button button-secondary${type === value ? ' workspace-tab-active' : ''}`}
              type="button"
              key={value}
              aria-pressed={type === value}
              onClick={() => {
                setType(value)
                setQuery('')
                setSelectedItem(null)
                setSearchState({ key: '', results: [], error: '' })
                setError('')
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {!selectedItem ? (
          <div className="quick-media-search field">
            <label htmlFor="quick-media-search">Поиск</label>
            <input
              id="quick-media-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Название или исполнитель"
              autoComplete="off"
              autoFocus
            />
            {isSearching && <p className="field-hint" role="status">Ищу…</p>}
            {searchError && <p className="form-error" role="alert">{searchError}</p>}
            {!isSearching && query.trim().length >= 2 && results.length === 0 && !searchError && (
              <p className="field-hint">Ничего не найдено.</p>
            )}
            {results.length > 0 && (
              <ul className="quick-media-results">
                {results.slice(0, 6).map((item) => (
                  <li key={`${item.type}-${item.externalId || item.title}`}>
                    <button type="button" onClick={() => chooseItem(item)}>
                      {item.coverUrl
                        ? <img src={item.coverUrl} alt="" referrerPolicy="no-referrer" />
                        : <span className="quick-media-placeholder">{getMediaIcon(item.type)}</span>}
                      <span>
                        <strong>{item.title}</strong>
                        <small>{[item.subtitle, item.year].filter(Boolean).join(' · ')}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <form className="quick-media-form" onSubmit={submit}>
            <div className="quick-media-selected">
              <MediaAttachmentCard item={{ ...selectedItem, rating }} />
              <button className="text-button" type="button" onClick={() => setSelectedItem(null)}>Выбрать другой элемент</button>
            </div>

            <div className="quick-media-fields">
              <div className="field">
                <label htmlFor="quick-media-date">Дата</label>
                <input
                  id="quick-media-date"
                  type="date"
                  min={dateLimits.min}
                  max={dateLimits.max}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="quick-media-diary">Дневник</label>
                <select id="quick-media-diary" value={diaryId} onChange={(event) => setDiaryId(event.target.value)}>
                  <option value="">Без дневника</option>
                  {diaries.map((diary) => <option key={diary.id} value={diary.id}>{diary.icon} {diary.name}</option>)}
                </select>
              </div>
              <div className="field quick-media-rating">
                <span>Оценка</span>
                <div role="group" aria-label="Оценка от 1 до 5 звёзд">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      className={value <= (rating || 0) ? 'is-selected' : ''}
                      type="button"
                      key={value}
                      aria-label={`${value} из 5`}
                      aria-pressed={rating === value}
                      onClick={() => setRating(value)}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </div>
              <div className="field quick-media-impression">
                <label htmlFor="quick-media-impression">Короткое впечатление (необязательно)</label>
                <input
                  id="quick-media-impression"
                  value={impression}
                  onChange={(event) => setImpression(event.target.value)}
                  placeholder="Пара слов о впечатлении"
                  maxLength={240}
                />
              </div>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="form-actions">
              <button className="button button-primary" type="submit" disabled={isSaving}>
                {isSaving ? 'Сохраняю…' : 'Отметить'}
              </button>
              <button className="button button-secondary" type="button" onClick={onClose} disabled={isSaving}>Отмена</button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

export default QuickMediaDialog

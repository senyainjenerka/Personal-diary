import { useEffect, useState } from 'react'
import useDebounce from '../hooks/useDebounce.js'
import { getErrorMessage, searchMedia } from '../api.js'
import MediaAttachmentCard from './MediaAttachmentCard.jsx'

const mediaTypes = [
  ['movie', '🎬 Фильм'],
  ['book', '📚 Книга'],
  ['track', '🎵 Песня дня'],
]

function MediaPicker({ items, onChange }) {
  const [activeType, setActiveType] = useState('')
  const [query, setQuery] = useState('')
  const [addError, setAddError] = useState('')
  const [searchState, setSearchState] = useState({ key: '', results: [], error: '', loading: false })
  const debouncedQuery = useDebounce(query, 400)
  const searchKey = `${activeType}:${debouncedQuery.trim()}`
  const hasSearchQuery = Boolean(activeType && debouncedQuery.trim().length >= 2 && debouncedQuery.trim() === query.trim())
  const currentSearch = searchState.key === searchKey
  const results = currentSearch ? searchState.results : []
  const error = addError || (currentSearch ? searchState.error : '')
  const isLoading = hasSearchQuery && (!currentSearch || searchState.loading)

  useEffect(() => {
    if (
      !activeType ||
      debouncedQuery.trim().length < 2 ||
      debouncedQuery.trim() !== query.trim()
    ) return undefined

    let isCurrent = true
    const key = `${activeType}:${debouncedQuery.trim()}`
    searchMedia(activeType, debouncedQuery.trim())
      .then((media) => {
        if (isCurrent) setSearchState({ key, results: media, error: '', loading: false })
      })
      .catch((requestError) => {
        if (isCurrent) setSearchState({
          key,
          results: [],
          error: getErrorMessage(requestError),
          loading: false
        })
      })
    return () => { isCurrent = false }
  }, [activeType, debouncedQuery, query])

  function addItem(item) {
    if (items.length >= 10) {
      setAddError('К одной записи можно прикрепить не более 10 медиаэлементов.')
      return
    }
    const alreadyAdded = items.some((saved) =>
      saved.type === item.type && saved.externalId && saved.externalId === item.externalId)
    if (!alreadyAdded) onChange([...items, { ...item, rating: null }])
    setQuery('')
    setAddError('')
  }

  function updateRating(index, rating) {
    onChange(items.map((item, itemIndex) => itemIndex === index
      ? { ...item, rating: item.rating === rating ? null : rating }
      : item))
  }

  function removeItem(index) {
    onChange(items.filter((_, itemIndex) => itemIndex !== index))
  }

  return (
    <section className="media-picker field-wide" aria-label="Фильмы, книги и музыка">
      <div className="media-picker-heading">
        <div><span className="section-kicker">ПАМЯТЬ В КАДРАХ И МЕЛОДИЯХ</span><strong>Добавить к записи</strong></div>
        <span className="media-picker-count">{items.length} / 10</span>
      </div>
      <div className="media-picker-types">
        {mediaTypes.map(([type, label]) => (
          <button
            className={`media-type-button${activeType === type ? ' is-active' : ''}`}
            type="button"
            key={type}
            onClick={() => {
              setActiveType((previous) => previous === type ? '' : type)
              setQuery('')
              setAddError('')
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {activeType && (
        <div className="media-search-box">
          <label htmlFor="media-search-query">Найти {activeType === 'movie' ? 'фильм' : activeType === 'book' ? 'книгу' : 'песню'}</label>
          <input
            id="media-search-query"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setAddError('')
            }}
            placeholder="Введите название или исполнителя"
            autoComplete="off"
          />
          {isLoading && <p className="field-hint" role="status">Ищу…</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {!isLoading && hasSearchQuery && results.length === 0 && !error && (
            <p className="field-hint">Ничего не найдено.</p>
          )}
          {results.length > 0 && (
            <ul className="media-search-results">
              {results.map((item) => (
                <li key={`${item.type}-${item.externalId}`}>
                  <button type="button" onClick={() => addItem(item)}>
                    {item.coverUrl
                      ? <img src={item.coverUrl} alt="" referrerPolicy="no-referrer" />
                      : <span className="media-search-placeholder">{item.type === 'movie' ? '🎬' : item.type === 'book' ? '📚' : '🎵'}</span>}
                    <span><strong>{item.title}</strong><small>{[item.subtitle, item.year].filter(Boolean).join(' · ')}</small></span>
                    <span className="media-search-add" aria-hidden="true">+</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {items.length > 0 && (
        <div className="media-picker-selected">
          {items.map((item, index) => (
            <div className="media-picker-item" key={`${item.type}-${item.externalId || item.title}-${index}`}>
              <MediaAttachmentCard item={item} compact />
              <div className="media-picker-item-actions">
                <div className="media-rating-picker" role="group" aria-label={`Оценка для ${item.title}`}>
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button
                      className={rating <= (item.rating || 0) ? 'is-selected' : ''}
                      type="button"
                      key={rating}
                      aria-label={`${rating} из 5`}
                      aria-pressed={item.rating === rating}
                      onClick={() => updateRating(index, rating)}
                    >
                      ★
                    </button>
                  ))}
                </div>
                <button className="text-button delete-button" type="button" onClick={() => removeItem(index)} aria-label={`Удалить ${item.title}`}>×</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default MediaPicker

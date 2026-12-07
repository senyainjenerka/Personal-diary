import { useEffect, useState } from 'react'
import { getErrorMessage, getMediaLibrary } from '../api.js'
import { getEntryDisplayTitle } from '../utils/mediaDisplay.js'
import MediaAttachmentCard from './MediaAttachmentCard.jsx'

const filters = [
  ['', 'Все'],
  ['movie', 'Фильмы'],
  ['book', 'Книги'],
  ['track', 'Музыка'],
]

function formatDate(value) {
  return new Intl.DateTimeFormat('ru-RU').format(new Date(`${value}T00:00:00`))
}

function MediaShelf({ refreshKey, onSelectEntry, onCreateMedia }) {
  const [type, setType] = useState('')
  const [result, setResult] = useState({ type: '', items: [], error: '', loading: true })

  useEffect(() => {
    let isCurrent = true
    getMediaLibrary(type)
      .then((items) => {
        if (isCurrent) setResult({ type, items, error: '', loading: false })
      })
      .catch((requestError) => {
        if (isCurrent) setResult({ type, items: [], error: getErrorMessage(requestError), loading: false })
      })
    return () => { isCurrent = false }
  }, [refreshKey, type])

  const isCurrentType = result.type === type
  const items = isCurrentType ? result.items : []
  const error = isCurrentType ? result.error : ''
  const isLoading = !isCurrentType || result.loading

  return (
    <section className="media-shelf" aria-labelledby="media-shelf-heading">
      <header className="media-shelf-heading">
        <div>
          <span className="section-kicker">КОЛЛЕКЦИЯ ВПЕЧАТЛЕНИЙ</span>
          <h2 id="media-shelf-heading">Медиатека</h2>
          <p>Фильмы, книги и музыка, сохранённые в твоих записях.</p>
        </div>
        <div className="media-shelf-tools">
          <div className="media-shelf-count">{items.length} {items.length === 1 ? 'элемент' : 'элементов'}</div>
          <button className="button button-secondary" type="button" onClick={onCreateMedia}>+ Медиа-отметка</button>
        </div>
      </header>
      <div className="media-shelf-filters" role="group" aria-label="Фильтр медиатеки">
        {filters.map(([value, label]) => (
          <button
            type="button"
            className={type === value ? 'is-active' : ''}
            key={value || 'all'}
            aria-pressed={type === value}
            onClick={() => setType(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {isLoading ? <p className="loading-state" role="status">Загружаю медиатеку…</p> : items.length === 0 ? (
        <div className="media-shelf-empty">
          <span aria-hidden="true">✦</span>
          <strong>На полке пока пусто</strong>
          <p>Создай медиа-отметку или добавь медиа к обычной записи — они появятся здесь.</p>
        </div>
      ) : (
        <div className="media-shelf-grid">
          {items.map((item) => (
            <article className="media-shelf-card" key={item.id}>
              <MediaAttachmentCard item={item} />
              <div className="media-shelf-entry">
                <span>{formatDate(item.entry.date)}</span>
                <strong title={getEntryDisplayTitle({ title: item.entry.title, mediaItems: [item] })}>
                  {getEntryDisplayTitle({ title: item.entry.title, mediaItems: [item] })}
                </strong>
              </div>
              <button className="text-button media-shelf-open" type="button" onClick={() => onSelectEntry(item.entry.id)}>
                Открыть запись →
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export default MediaShelf

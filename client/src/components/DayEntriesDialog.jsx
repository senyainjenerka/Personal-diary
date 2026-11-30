import { useEffect, useState } from 'react'
import { fetchEntries, getErrorMessage } from '../api.js'
import PhotoGallery from './PhotoGallery.jsx'

function DayEntriesDialog({ date, onClose }) {
  const [entries, setEntries] = useState([])
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    let isMounted = true
    fetchEntries({ date, limit: 50, sort: 'date-asc' })
      .then((response) => {
        if (isMounted) {
          setEntries(response.data)
          setTotal(response.total)
        }
      })
      .catch((requestError) => {
        if (isMounted) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })
    return () => { isMounted = false }
  }, [date])

  return (
    <div
      className="random-entry-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="random-entry-dialog day-entries-dialog" role="dialog" aria-modal="true" aria-labelledby="day-entries-heading">
        <div className="random-entry-heading">
          <div>
            <h2 id="day-entries-heading">Записи за {new Date(`${date}T00:00:00`).toLocaleDateString('ru-RU')}</h2>
            <p>{total} {total === 1 ? 'запись' : 'записей'}</p>
          </div>
          <button className="button button-secondary" type="button" onClick={onClose}>Закрыть</button>
        </div>
        {isLoading && <p className="loading-state" role="status">Загружаю записи…</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {!isLoading && !error && entries.length === 0 && <p className="empty-state">В этот день записей нет.</p>}
        {total > entries.length && <p className="field-hint">Показаны первые {entries.length} из {total} записей за этот день.</p>}
        <div className="day-entries-list">
          {entries.map((entry) => (
            <article className="day-entry-card" key={entry.id}>
              <h3>{entry.title}</h3>
              <p>{entry.content}</p>
              {entry.mood && <span className="mood-stamp">{entry.mood}</span>}
              <PhotoGallery photos={entry.photos} title={entry.title} />
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

export default DayEntriesDialog

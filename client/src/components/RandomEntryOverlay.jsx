import { useCallback, useEffect, useRef, useState } from 'react'
import { fileUrl, getErrorMessage, getRandomEntry } from '../api.js'

function RandomEntryOverlay({ onClose }) {
  const [entry, setEntry] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const requestControllerRef = useRef(null)
  const entryRef = useRef(null)

  const loadRandom = useCallback(async (excludeId, initial = false) => {
    requestControllerRef.current?.abort()
    const controller = new AbortController()
    requestControllerRef.current = controller
    if (!initial) {
      setIsLoading(true)
      setError('')
    }
    try {
      const randomEntry = await getRandomEntry(excludeId, controller.signal)
      entryRef.current = randomEntry
      setEntry(randomEntry)
    } catch (requestError) {
      if (requestError.code === 'ERR_CANCELED') return
      setError(
        requestError.response?.status === 404
          ? entryRef.current
            ? 'Других записей пока нет.'
            : 'В дневнике пока нет записей.'
          : getErrorMessage(requestError),
      )
    } finally {
      if (requestControllerRef.current === controller) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const startupTimer = window.setTimeout(() => loadRandom(undefined, true), 0)
    return () => {
      window.clearTimeout(startupTimer)
      requestControllerRef.current?.abort()
      requestControllerRef.current = null
    }
  }, [loadRandom])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="random-entry-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section
        className="random-entry-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="random-entry-heading"
      >
        <div className="random-entry-heading">
          <h2 id="random-entry-heading">Страница наугад</h2>
          <button className="text-button" type="button" onClick={onClose} aria-label="Закрыть">
            Закрыть
          </button>
        </div>
        {isLoading ? (
          <p className="loading-state" role="status">Ищу страницу…</p>
        ) : (
          <>
            {error && <p className="form-error" role="status">{error}</p>}
            {entry && (
              <article className={`entry-sheet random-entry-card${entry.isPrivate ? ' entry-private' : ''}`}>
                <time className="random-entry-date" dateTime={entry.date}>{entry.date}</time>
                <h3>{entry.title}</h3>
                {entry.mood && <span className="mood-stamp">{entry.mood}</span>}
                {entry.location && <p className="entry-location">{entry.location}</p>}
                <p className="entry-content">{entry.content}</p>
                {entry.tags.length > 0 && (
                  <p className="tag-list">{entry.tags.map((tag) => <span className="tag-text" key={tag}>#{tag}</span>)}</p>
                )}
                {entry.photos.length > 0 && (
                  <div className="photo-list">
                    {entry.photos.map((photo) => (
                      <img className="entry-photo" src={fileUrl(photo)} alt="" key={photo} />
                    ))}
                  </div>
                )}
              </article>
            )}
          </>
        )}
        <div className="random-entry-actions">
          <button className="button button-secondary" type="button" onClick={() => loadRandom(entry?.id)} disabled={isLoading || !entry}>
            Ещё одна
          </button>
          <button className="button button-primary" type="button" onClick={onClose}>Готово</button>
        </div>
      </section>
    </div>
  )
}

export default RandomEntryOverlay

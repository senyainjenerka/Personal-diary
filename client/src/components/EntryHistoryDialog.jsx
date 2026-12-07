import { useEffect, useState } from 'react'
import { fetchRevisions, getErrorMessage, restoreRevision } from '../api.js'
import { getEntryDisplayTitle } from '../utils/mediaDisplay.js'

function EntryHistoryDialog({ entryId, entry, onClose, onRestored }) {
  const [revisions, setRevisions] = useState([])
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    fetchRevisions(entryId)
      .then(setRevisions)
      .catch((requestError) => setError(getErrorMessage(requestError)))
      .finally(() => setIsLoading(false))
  }, [entryId])

  async function restore(revisionId) {
    setError('')
    try {
      await restoreRevision(entryId, revisionId)
      onRestored()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  return (
    <div className="random-entry-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="random-entry-dialog" role="dialog" aria-modal="true" aria-labelledby="history-heading">
        <div className="random-entry-heading">
          <h2 id="history-heading">История версий</h2>
          <button className="text-button" type="button" onClick={onClose}>Закрыть</button>
        </div>
        {isLoading && <p role="status">Загружаю версии…</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {!isLoading && revisions.length === 0 && <p>Старых версий пока нет.</p>}
        <div className="revision-list">
          {revisions.map((revision) => (
            <article className="revision-card" key={revision.id}>
              <time dateTime={revision.createdAt}>{new Date(revision.createdAt).toLocaleString('ru-RU')}</time>
              <h3>{revision.title || getEntryDisplayTitle({ mediaItems: entry?.mediaItems })}</h3>
              {revision.mood && <span className="mood-stamp">{revision.mood}</span>}
              {revision.content && <p className="entry-content">{revision.content}</p>}
              <button className="text-button" type="button" onClick={() => restore(revision.id)}>
                Откатиться к этой версии
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

export default EntryHistoryDialog

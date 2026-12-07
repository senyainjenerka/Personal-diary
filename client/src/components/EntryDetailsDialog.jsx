import { useEffect, useState } from 'react'
import { fetchEntryById, getErrorMessage } from '../api.js'
import EntryItem from './EntryItem.jsx'

function EntryDetailsDialog({ entryId, onClose }) {
  const [entry, setEntry] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let isCurrent = true

    fetchEntryById(entryId)
      .then((result) => {
        if (isCurrent) setEntry(result)
      })
      .catch((requestError) => {
        if (isCurrent) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })

    return () => { isCurrent = false }
  }, [entryId])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="random-entry-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="random-entry-dialog entry-details-dialog" role="dialog" aria-modal="true" aria-labelledby="entry-details-heading">
        <div className="random-entry-heading">
          <h2 id="entry-details-heading">Запись</h2>
          <button className="button button-secondary" type="button" onClick={onClose}>Закрыть</button>
        </div>
        {isLoading && <p className="loading-state" role="status">Загружаю запись…</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {entry && <EntryItem entry={entry} search="" isHighlighted={false} readOnly />}
      </section>
    </div>
  )
}

export default EntryDetailsDialog

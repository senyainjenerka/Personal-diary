import { useEffect } from 'react'
import EntryForm from './EntryForm.jsx'

function EntryFormDialog({ title, entry, diaries, prompt, initialTags, onSave, onClose }) {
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
      <section className="random-entry-dialog entry-form-dialog" role="dialog" aria-modal="true" aria-labelledby="entry-dialog-heading">
        <div className="random-entry-heading">
          <h2 id="entry-dialog-heading">{title}</h2>
          <button className="button button-secondary" type="button" onClick={onClose}>Закрыть</button>
        </div>
        <EntryForm
          key={entry?.id ?? `${prompt}-${initialTags}`}
          entry={entry}
          diaries={diaries}
          prompt={prompt}
          initialTags={initialTags}
          onSave={onSave}
          onCancel={onClose}
        />
      </section>
    </div>
  )
}

export default EntryFormDialog

import { useEffect } from 'react'

function ConfirmationDialog({
  title,
  message,
  confirmLabel,
  isSubmitting,
  error,
  onConfirm,
  onClose,
}) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  return (
    <div
      className="confirmation-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose()
      }}
    >
      <section className="confirmation-dialog" role="dialog" aria-modal="true" aria-labelledby="confirmation-heading">
        <h2 id="confirmation-heading">{title}</h2>
        <p>{message}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="confirmation-actions">
          <button className="button button-secondary" type="button" onClick={onClose} disabled={isSubmitting}>
            Отмена
          </button>
          <button className="button button-primary confirmation-danger" type="button" onClick={onConfirm} disabled={isSubmitting}>
            {isSubmitting ? 'Подождите…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}

export default ConfirmationDialog

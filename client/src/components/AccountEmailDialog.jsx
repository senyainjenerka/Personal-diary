import { useEffect, useState } from 'react'
import { getErrorMessage, updateProfileEmail } from '../api.js'

function AccountEmailDialog({ currentEmail, onClose, onEmailUpdated }) {
  const [email, setEmail] = useState(currentEmail)
  const [currentPassword, setCurrentPassword] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  async function submit(event) {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      const result = await updateProfileEmail(email, currentPassword)
      onEmailUpdated(result.data.email)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="random-entry-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSaving) onClose()
      }}
    >
      <section className="random-entry-dialog account-email-dialog" role="dialog" aria-modal="true" aria-labelledby="account-email-heading">
        <div className="random-entry-heading">
          <div>
            <span className="section-kicker">АККАУНТ</span>
            <h2 id="account-email-heading">Изменить электронную почту</h2>
          </div>
          <button className="button button-secondary" type="button" onClick={onClose} disabled={isSaving}>
            Закрыть
          </button>
        </div>
        <form className="account-email-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="account-new-email">Новый email</label>
            <input
              id="account-new-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="account-current-password">Текущий пароль для подтверждения</label>
            <input
              id="account-current-password"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={isSaving}>
              {isSaving ? 'Сохраняю…' : 'Сохранить email'}
            </button>
            <button className="button button-secondary" type="button" onClick={onClose} disabled={isSaving}>
              Отмена
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default AccountEmailDialog

import { useState } from 'react'
import { fetchProfile, getErrorMessage, login, register } from '../api.js'

function AuthPanel({ onAuthenticated }) {
  const [isRegistering, setIsRegistering] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      if (isRegistering) await register(email, password)
      const { data } = await login(email, password)
      window.localStorage.setItem('token', data.token)
      const profile = await fetchProfile()
      onAuthenticated(profile.data)
    } catch (requestError) {
      window.localStorage.removeItem('token')
      setError(getErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="auth-section" aria-labelledby="auth-heading">
      <div className="section-heading">
        <h2 id="auth-heading">{isRegistering ? 'Создать дневник' : 'Войти в дневник'}</h2>
        <p>Записи будут доступны только в вашем аккаунте.</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="auth-email">Электронная почта</label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="auth-password">Пароль</label>
          <input
            id="auth-password"
            type="password"
            autoComplete={isRegistering ? 'new-password' : 'current-password'}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Подождите…' : isRegistering ? 'Зарегистрироваться' : 'Войти'}
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setIsRegistering((previous) => !previous)
              setError('')
            }}
          >
            {isRegistering ? 'У меня уже есть аккаунт' : 'Создать аккаунт'}
          </button>
        </div>
      </form>
    </section>
  )
}

export default AuthPanel

import { useEffect, useState } from 'react'
import {
  fetchProfile,
  getErrorMessage,
  login,
  register,
  resendVerificationCode,
  verifyEmail,
} from '../api.js'

function AuthPanel({ onAuthenticated }) {
  const [isRegistering, setIsRegistering] = useState(false)
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [resendCountdown, setResendCountdown] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!isVerifyingEmail || resendCountdown === 0) return undefined
    const timer = window.setInterval(() => {
      setResendCountdown((seconds) => Math.max(0, seconds - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isVerifyingEmail, resendCountdown])

  function startVerification(message, retryAfter = 60) {
    setIsVerifyingEmail(true)
    setIsRegistering(false)
    setEmail((value) => value.trim().toLowerCase())
    setPassword('')
    setVerificationCode('')
    setResendCountdown(retryAfter)
    setError('')
    setNotice(message)
  }

  function clearCredentials() {
    setEmail('')
    setPassword('')
    setVerificationCode('')
    setResendCountdown(0)
    setError('')
    setNotice('')
  }

  function switchAuthMode() {
    if (isSubmitting) return
    clearCredentials()
    setIsVerifyingEmail(false)
    setIsRegistering((previous) => !previous)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSubmitting(true)
    try {
      if (isVerifyingEmail) {
        const { data } = await verifyEmail(email, verificationCode.trim())
        window.localStorage.setItem('token', data.token)
        onAuthenticated(data.user)
      } else if (isRegistering) {
        await register(email, password)
        startVerification(`Код подтверждения отправлен на ${email.trim()}.`)
      } else {
        const { data } = await login(email, password)
        window.localStorage.setItem('token', data.token)
        try {
          const profile = await fetchProfile()
          onAuthenticated(profile.data)
        } catch (requestError) {
          window.localStorage.removeItem('token')
          throw requestError
        }
      }
    } catch (requestError) {
      if (
        requestError.response?.status === 403 &&
        requestError.response.data?.code === 'EMAIL_NOT_VERIFIED'
      ) {
        startVerification(
          'Сначала подтвердите email. Отправьте код повторно, если письмо не пришло.',
          requestError.response.data?.retryAfter ?? 60,
        )
      } else {
        setError(getErrorMessage(requestError))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResendCode() {
    setError('')
    setNotice('')
    setIsSubmitting(true)
    try {
      await resendVerificationCode(email)
      setResendCountdown(60)
      setNotice(`Новый код отправлен на ${email.trim()}.`)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
      if (requestError.response?.status === 429) {
        setResendCountdown(requestError.response.data?.retryAfter ?? 60)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="auth-section" aria-labelledby="auth-heading">
      <div className="section-heading">
        <h2 id="auth-heading">
          {isVerifyingEmail ? 'Подтвердите почту' : isRegistering ? 'Создать дневник' : 'Войти в дневник'}
        </h2>
        <p>{isVerifyingEmail
          ? 'Введите шестизначный код из письма, чтобы завершить регистрацию.'
          : 'Записи будут доступны только в вашем аккаунте.'}</p>
      </div>
      <form
        key={isVerifyingEmail ? 'verify-email' : isRegistering ? 'register' : 'login'}
        className="auth-form"
        onSubmit={handleSubmit}
      >
        <div className="field">
          <label htmlFor="auth-email">Электронная почта</label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            readOnly={isVerifyingEmail}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        {!isVerifyingEmail && (
          <div className="field">
            <label htmlFor="auth-password">Пароль</label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              required
              minLength={isRegistering ? 6 : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
        )}
        {isVerifyingEmail && (
          <div className="field">
            <label htmlFor="verification-code">Код подтверждения</label>
            <input
              id="verification-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              autoFocus
              required
              value={verificationCode}
              onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </div>
        )}
        {notice && <p className="form-success" role="status">{notice}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Подождите…' : isVerifyingEmail ? 'Подтвердить email' : isRegistering ? 'Зарегистрироваться' : 'Войти'}
          </button>
          {isVerifyingEmail ? (
            <>
              <button
                className="text-button"
                type="button"
                disabled={isSubmitting || resendCountdown > 0}
                onClick={handleResendCode}
              >
                {resendCountdown > 0 ? `Отправить код повторно · ${resendCountdown} сек.` : 'Отправить код повторно'}
              </button>
              <button
                className="text-button"
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setIsVerifyingEmail(false)
                  setIsRegistering(false)
                  clearCredentials()
                }}
              >
                Назад ко входу
              </button>
            </>
          ) : (
            <button
              className="text-button"
              type="button"
              disabled={isSubmitting}
              onClick={switchAuthMode}
            >
              {isRegistering ? 'У меня уже есть аккаунт' : 'Создать аккаунт'}
            </button>
          )}
        </div>
      </form>
    </section>
  )
}

export default AuthPanel

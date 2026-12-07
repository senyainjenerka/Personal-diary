import { useEffect, useState } from 'react'
import {
  getErrorMessage,
  resendProfileEmailCode,
  updateProfileEmail,
  verifyProfileEmail,
} from '../api.js'

function AccountEmailDialog({
  currentEmail,
  pendingEmail = '',
  emailChangeRetryAfter = 0,
  onClose,
  onEmailUpdated,
  onVerificationStarted,
}) {
  const [email, setEmail] = useState(pendingEmail)
  const [currentPassword, setCurrentPassword] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(Boolean(pendingEmail))
  const [resendCountdown, setResendCountdown] = useState(emailChangeRetryAfter)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!isVerifyingEmail || resendCountdown === 0) return undefined
    const timer = window.setInterval(() => {
      setResendCountdown((seconds) => Math.max(0, seconds - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isVerifyingEmail, resendCountdown])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isSaving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSaving, onClose])

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSaving(true)
    try {
      if (isVerifyingEmail) {
        const result = await verifyProfileEmail(verificationCode.trim())
        onEmailUpdated(result.data.email)
        return
      }

      const result = await updateProfileEmail(email, currentPassword)
      setEmail(result.data.email)
      setCurrentPassword('')
      setVerificationCode('')
      setIsVerifyingEmail(true)
      setResendCountdown(result.data.retryAfter ?? 60)
      setNotice(`Код отправлен на ${result.data.email}. Старый адрес останется в аккаунте до подтверждения.`)
      onVerificationStarted(result.data.email, result.data.retryAfter ?? 60)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsSaving(false)
    }
  }

  async function resendCode() {
    setError('')
    setNotice('')
    setIsSaving(true)
    try {
      await resendProfileEmailCode()
      setResendCountdown(60)
      setNotice(`Новый код отправлен на ${email}.`)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
      if (requestError.response?.status === 429) {
        setResendCountdown(requestError.response.data?.retryAfter ?? 60)
      }
    } finally {
      setIsSaving(false)
    }
  }

  function editAddress() {
    setIsVerifyingEmail(false)
    setEmail('')
    setCurrentPassword('')
    setVerificationCode('')
    setResendCountdown(0)
    setNotice('')
    setError('')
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
            <h2 id="account-email-heading">{isVerifyingEmail ? 'Подтвердите новый email' : 'Изменить электронную почту'}</h2>
          </div>
          <button className="button button-secondary" type="button" onClick={onClose} disabled={isSaving}>
            Закрыть
          </button>
        </div>
        <p>Текущий адрес: <strong>{currentEmail}</strong></p>
        <form className="account-email-form" onSubmit={submit}>
          {!isVerifyingEmail ? (
            <>
              <div className="field">
                <label htmlFor="account-new-email">Новый email</label>
                <input
                  id="account-new-email"
                  type="email"
                  autoComplete="email"
                  autoFocus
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
            </>
          ) : (
            <div className="field">
              <label htmlFor="account-email-code">Код из письма на {email}</label>
              <input
                id="account-email-code"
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
            <button className="button button-primary" type="submit" disabled={isSaving}>
              {isSaving
                ? 'Подождите…'
                : isVerifyingEmail
                  ? 'Подтвердить новый email'
                  : 'Отправить код'}
            </button>
            {isVerifyingEmail ? (
              <>
                <button
                  className="text-button"
                  type="button"
                  disabled={isSaving || resendCountdown > 0}
                  onClick={resendCode}
                >
                  {resendCountdown > 0 ? `Отправить код повторно · ${resendCountdown} сек.` : 'Отправить код повторно'}
                </button>
                <button className="text-button" type="button" disabled={isSaving} onClick={editAddress}>
                  Указать другой адрес
                </button>
              </>
            ) : (
              <button className="button button-secondary" type="button" onClick={onClose} disabled={isSaving}>
                Отмена
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  )
}

export default AccountEmailDialog

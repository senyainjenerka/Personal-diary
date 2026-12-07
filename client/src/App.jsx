import { useCallback, useEffect, useState } from 'react'
import './App.css'
import flower from './assets/flover.png'
import AccountEmailDialog from './components/AccountEmailDialog.jsx'
import AuthPanel from './components/AuthPanel.jsx'
import EntryManager from './components/EntryManager.jsx'
import TelegramLinkButton from './components/TelegramLinkButton.jsx'
import { fetchProfile, getErrorMessage, setUnauthorizedHandler } from './api.js'
import { disconnectDiarySocket } from './socket.js'

function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(() => Boolean(window.localStorage.getItem('token')))
  const [authError, setAuthError] = useState('')
  const [isEmailDialogOpen, setIsEmailDialogOpen] = useState(false)

  const handleUnauthorized = useCallback(() => {
    setUser(null)
    setAuthLoading(false)
    setAuthError('Сессия истекла. Войдите снова.')
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized)
    if (!window.localStorage.getItem('token')) {
      return () => setUnauthorizedHandler(() => {})
    }

    fetchProfile()
      .then((response) => setUser(response.data))
      .catch((error) => {
        if (error.response?.status !== 401) setAuthError(getErrorMessage(error))
      })
      .finally(() => setAuthLoading(false))

    return () => setUnauthorizedHandler(() => {})
  }, [handleUnauthorized])

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== 'token') return
      disconnectDiarySocket()
      setUser(null)
      setAuthError('')
      if (!event.newValue) {
        setAuthLoading(false)
        return
      }

      setAuthLoading(true)
      fetchProfile()
        .then((response) => {
          if (window.localStorage.getItem('token') === event.newValue) setUser(response.data)
        })
        .catch((error) => {
          if (window.localStorage.getItem('token') === event.newValue) setAuthError(getErrorMessage(error))
        })
        .finally(() => {
          if (window.localStorage.getItem('token') === event.newValue) setAuthLoading(false)
        })
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const logout = useCallback(() => {
    disconnectDiarySocket()
    window.localStorage.removeItem('token')
    setUser(null)
  }, [])

  return (
    <main className="app-shell">
      <header className="app-header">
        <img className="header-deco header-deco-leaf" src={flower} alt="" />
        <div className="header-title">
          <p className="header-kicker">личный дневник</p>
          <h1>Мой дневник</h1>
          <p className="header-tagline">Тихие заметки о днях, настроении и мелочах</p>
          {user && (
            <div className="account-bar">
              <button
                className="text-button account-email-button"
                type="button"
                aria-label={`Изменить email ${user.email}`}
                title="Нажмите, чтобы изменить email"
                onClick={() => setIsEmailDialogOpen(true)}
              >
                {user.email}
              </button>
              <TelegramLinkButton connected={Boolean(user.telegramChatId)} />
              <button className="text-button" type="button" onClick={logout}>Выйти</button>
            </div>
          )}
        </div>
      </header>
      {authLoading ? (
        <div className="loading-state" role="status">Проверяю сессию…</div>
      ) : user ? (
        <EntryManager />
      ) : (
        <>
          {authError && <p className="form-error auth-error" role="alert">{authError}</p>}
          <AuthPanel onAuthenticated={(profile) => {
            setAuthError('')
            setUser(profile)
          }} />
        </>
      )}
      {user && isEmailDialogOpen && (
        <AccountEmailDialog
          currentEmail={user.email}
          pendingEmail={user.pendingEmail}
          emailChangeRetryAfter={user.emailChangeRetryAfter}
          onClose={() => setIsEmailDialogOpen(false)}
          onVerificationStarted={(pendingEmail, retryAfter) => {
            setUser((currentUser) => currentUser
              ? { ...currentUser, pendingEmail, emailChangeRetryAfter: retryAfter }
              : currentUser)
          }}
          onEmailUpdated={(email) => {
            setUser((currentUser) => currentUser
              ? { ...currentUser, email, pendingEmail: null, emailChangeRetryAfter: 0 }
              : currentUser)
            setIsEmailDialogOpen(false)
          }}
        />
      )}
      <footer className="app-footer">
        <span className="footer-flower" aria-hidden="true">❀</span>
        Ваши записи хранятся в личном аккаунте.
      </footer>
    </main>
  )
}

export default App

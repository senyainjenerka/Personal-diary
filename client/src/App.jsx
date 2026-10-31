import { useCallback, useEffect, useState } from 'react'
import './App.css'
import AuthPanel from './components/AuthPanel.jsx'
import EntryManager from './components/EntryManager.jsx'
import { fetchProfile, getErrorMessage, setUnauthorizedHandler } from './api.js'

function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(() => Boolean(window.localStorage.getItem('token')))
  const [authError, setAuthError] = useState('')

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

  const logout = useCallback(() => {
    window.localStorage.removeItem('token')
    setUser(null)
  }, [])

  return (
    <main className="app-shell">
      <header className="app-header">
       <img className="header-deco header-deco-leaf" src="/src/assets/flover.png" alt="" />
        <div className="header-title">
          <p className="header-kicker">личный дневник</p>
          <h1>Мой дневник</h1>
          <p className="header-tagline">Тихие заметки о днях, настроении и мелочах</p>
          {user && (
            <div className="account-bar">
              <span>{user.email}</span>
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
      <footer className="app-footer">
        <span className="footer-flower" aria-hidden="true">❀</span>
        Ваши записи хранятся в личном аккаунте.
      </footer>
    </main>
  )
}

export default App

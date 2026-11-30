import { useState } from 'react'
import { getErrorMessage, requestTelegramLink } from '../api.js'

function TelegramLinkButton({ connected }) {
  const [linkData, setLinkData] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  async function createLink() {
    setIsLoading(true)
    setError('')
    try {
      setLinkData(await requestTelegramLink())
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="telegram-link">
      <button className="text-button" type="button" onClick={createLink} disabled={isLoading}>
        {isLoading ? 'Создаю код…' : connected ? 'Переподключить Telegram' : 'Подключить Telegram'}
      </button>
      {linkData && (
        <p className="field-hint">
          В боте отправьте <code>/start {linkData.code}</code>. Код действует 10 минут.
          {linkData.botUsername && (
            <> <a href={`https://t.me/${linkData.botUsername}?start=${linkData.code}`} target="_blank" rel="noreferrer">Открыть бота</a></>
          )}
        </p>
      )}
      {error && <span className="form-error" role="alert">{error}</span>}
    </div>
  )
}

export default TelegramLinkButton

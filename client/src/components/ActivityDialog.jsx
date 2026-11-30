import { useEffect, useState } from 'react'
import { fetchActivity, getErrorMessage } from '../api.js'

const actionLabels = {
  created: 'Создана запись',
  updated: 'Изменена запись',
  deleted: 'Запись перемещена в корзину',
  restored: 'Запись восстановлена',
  telegram_reply: 'Ответ из Telegram сохранён',
}

function ActivityDialog({ onClose }) {
  const [records, setRecords] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    fetchActivity().then(setRecords).catch((requestError) => setError(getErrorMessage(requestError)))
  }, [])

  return (
    <div className="random-entry-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="random-entry-dialog" role="dialog" aria-modal="true" aria-labelledby="activity-heading">
        <div className="random-entry-heading">
          <h2 id="activity-heading">История активности</h2>
          <button className="text-button" type="button" onClick={onClose}>Закрыть</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {!error && records.length === 0 && <p>Записей активности пока нет.</p>}
        <ul className="activity-list">
          {records.map((record) => (
            <li key={record._id}>
              <time dateTime={record.createdAt}>{new Date(record.createdAt).toLocaleString('ru-RU')}</time>
              <span>{actionLabels[record.action] ?? record.action}</span>
              {record.meta?.title && <strong>«{record.meta.title}»</strong>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export default ActivityDialog

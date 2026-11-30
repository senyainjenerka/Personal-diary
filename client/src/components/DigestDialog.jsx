import { useEffect, useState } from 'react'
import { fetchDigest, getErrorMessage } from '../api.js'

const moodLabels = {
  happy: 'Радостное',
  calm: 'Спокойное',
  neutral: 'Нейтральное',
  focused: 'Сосредоточенное',
  excited: 'Воодушевлённое',
  tired: 'Усталое',
  sad: 'Грустное',
}

function DigestChart({ title, items, prefix = '', emptyText }) {
  const maximum = Math.max(...items.map((item) => item.count), 0)
  return (
    <section className="digest-chart">
      <h3>{title}</h3>
      {items.length === 0 ? <p className="digest-empty">{emptyText}</p> : items.map((item) => (
        <div className="digest-chart-row" key={item.name} role="img" aria-label={`${prefix}${item.name}: ${item.count}`}>
          <div className="digest-chart-label">
            <span>{prefix}{item.name}</span>
            <strong>{item.count}</strong>
          </div>
          <div className="digest-chart-track">
            <span style={{ width: `${Math.max(5, (item.count / maximum) * 100)}%` }} />
          </div>
        </div>
      ))}
    </section>
  )
}

function DigestDialog({ onClose }) {
  const [digest, setDigest] = useState(null)
  const [period, setPeriod] = useState('week')
  const [error, setError] = useState('')

  useEffect(() => {
    fetchDigest(period)
      .then(setDigest)
      .catch((requestError) => setError(getErrorMessage(requestError)))
  }, [period])

  return (
    <div className="random-entry-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="random-entry-dialog" role="dialog" aria-modal="true" aria-labelledby="digest-heading">
        <div className="random-entry-heading">
          <h2 id="digest-heading">Итоги дневника</h2>
          <button className="text-button" type="button" onClick={onClose}>Закрыть</button>
        </div>
        <label className="digest-period">
          Период
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="week">Неделя</option>
            <option value="month">Месяц</option>
          </select>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        {digest && (
          <div className="digest-content">
            <p>{digest.summary}</p>
            <div className="digest-total-card">
              <strong>{digest.count}</strong>
              <span>записей за период</span>
            </div>
            <div className="digest-charts">
              <DigestChart
                title="Настроение"
                items={Object.entries(digest.moods).map(([name, count]) => ({ name: moodLabels[name] ?? name, count }))}
                emptyText="Записей с настроением пока нет."
              />
              <DigestChart title="Дневники" items={digest.diaries} emptyText="Дневники пока не выбраны." />
              <DigestChart title="Популярные теги" items={digest.tags} prefix="#" emptyText="Теги пока не добавлены." />
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

export default DigestDialog

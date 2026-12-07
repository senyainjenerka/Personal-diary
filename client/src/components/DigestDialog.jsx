import { useEffect, useState } from 'react'
import { fetchDigest, getErrorMessage } from '../api.js'
import { getMediaIcon } from '../utils/mediaDisplay.js'

const moods = [
  ['happy', 'Радостное', '#e7a94b'],
  ['calm', 'Спокойное', '#69a982'],
  ['neutral', 'Нейтральное', '#8198a8'],
  ['focused', 'Сосредоточенное', '#7782c4'],
  ['excited', 'Воодушевлённое', '#d97588'],
  ['tired', 'Усталое', '#a28bb7'],
  ['sad', 'Грустное', '#6685a5'],
]

function formatDay(value, options) {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...options })
    .format(new Date(`${value}T00:00:00.000Z`))
}

function createMoodGradient(moodCounts, total) {
  if (!total) return 'conic-gradient(#e9ede7 0 100%)'
  let position = 0
  const stops = moods.flatMap(([key, , color]) => {
    const count = moodCounts[key] || 0
    if (!count) return []
    const start = position
    position += (count / total) * 100
    return [`${color} ${start}%`, `${color} ${position}%`]
  })
  return `conic-gradient(${stops.join(', ')})`
}

function DigestDialog({ onClose }) {
  const [period, setPeriod] = useState('week')
  const [result, setResult] = useState({ period: 'week', digest: null, error: '', isLoading: true })

  useEffect(() => {
    let isCurrent = true
    fetchDigest(period)
      .then((digest) => {
        if (isCurrent) setResult({ period, digest, error: '', isLoading: false })
      })
      .catch((requestError) => {
        if (isCurrent) setResult({ period, digest: null, error: getErrorMessage(requestError), isLoading: false })
      })
    return () => { isCurrent = false }
  }, [period])

  const isCurrentPeriod = result.period === period
  const digest = isCurrentPeriod ? result.digest : null
  const error = isCurrentPeriod ? result.error : ''
  const isLoading = !isCurrentPeriod || result.isLoading
  const moodTotal = digest ? Object.values(digest.moods).reduce((sum, count) => sum + count, 0) : 0
  const media = digest?.media ?? {
    total: Object.values(digest?.mediaCounts || {}).reduce((sum, count) => sum + count, 0),
    movies: digest?.mediaCounts?.movie || 0,
    books: digest?.mediaCounts?.book || 0,
    tracks: digest?.mediaCounts?.track || 0,
    averageRating: null,
    highlights: []
  }
  const activeDays = digest?.dailyCounts?.filter((day) => day.count > 0).length ?? 0
  const activityMaximum = Math.max(...(digest?.dailyCounts ?? []).map((day) => day.count), 1)

  return (
    <div className="random-entry-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="random-entry-dialog digest-dialog" role="dialog" aria-modal="true" aria-labelledby="digest-heading">
        <div className="random-entry-heading digest-dialog-heading">
          <div>
            <span className="digest-eyebrow">ТВОЙ ДНЕВНИК · ЛИЧНЫЕ ИТОГИ</span>
            <h2 id="digest-heading">Время оглянуться ✨</h2>
          </div>
          <button className="text-button" type="button" onClick={onClose}>Закрыть</button>
        </div>
        <div className="digest-period-switch" role="group" aria-label="Период итогов">
          <button className={period === 'week' ? 'is-active' : ''} type="button" onClick={() => setPeriod('week')}>Неделя</button>
          <button className={period === 'month' ? 'is-active' : ''} type="button" onClick={() => setPeriod('month')}>Месяц</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {isLoading && <p className="loading-state" role="status">Собираю моменты…</p>}
        {digest && !isLoading && (
          <div className="digest-dashboard">
            <section className="digest-hero">
              <span className="digest-hero-orb" aria-hidden="true">✦</span>
              <div>
                <p>{period === 'week' ? 'ТВОЯ НЕДЕЛЯ' : 'ТВОЙ МЕСЯЦ'}</p>
                <h3>{formatDay(digest.from, { day: 'numeric', month: 'long' })} — {formatDay(digest.to, { day: 'numeric', month: 'long' })}</h3>
                <span>Каждая запись — маленькая часть большой истории.</span>
              </div>
            </section>

            <div className="digest-metrics">
              <article className="digest-metric digest-metric-primary">
                <span>Записей</span>
                <strong>{digest.count}</strong>
                <small>сохранённых моментов</small>
              </article>
              <article className="digest-metric">
                <span>Активных дней</span>
                <strong>{activeDays}<small> / {digest.dailyCounts?.length ?? 0}</small></strong>
                <small>дней с заметками</small>
              </article>
              <article className="digest-metric">
                <span>Дневников</span>
                <strong>{digest.diaries.length}</strong>
                <small>областей жизни</small>
              </article>
              <article className="digest-metric">
                <span>Тегов</span>
                <strong>{digest.tagCount ?? digest.tags.length}</strong>
                <small>тем и идей</small>
              </article>
              <article className="digest-metric digest-total-card">
                <span>Медиатека</span>
                <strong>{media.total}</strong>
                <small>отметок за период</small>
                {media.averageRating != null && <span className="digest-total-rating">★ {media.averageRating}</span>}
              </article>
            </div>

            <div className="digest-dashboard-grid">
              <section className="digest-panel digest-activity-panel">
                <div className="digest-panel-heading">
                  <div><span className="digest-eyebrow">РИТМ</span><h3>Твоя активность</h3></div>
                  <span className="digest-panel-note">{activeDays} {activeDays === 1 ? 'день' : 'дней'}</span>
                </div>
                <div className={`digest-activity-chart${period === 'month' ? ' is-month' : ''}`}>
                  {(digest.dailyCounts ?? []).map((day) => (
                    <div className="digest-day-column" key={day.date} title={`${formatDay(day.date, { day: 'numeric', month: 'long' })}: ${day.count} записей`}>
                      <span className="digest-day-count">{day.count || ''}</span>
                      <div className="digest-day-track">
                        <span style={{ height: `${day.count ? Math.max(8, (day.count / activityMaximum) * 100) : 0}%` }} />
                      </div>
                      <span className="digest-day-label">
                        {period === 'week'
                          ? formatDay(day.date, { weekday: 'short' }).replace('.', '')
                          : formatDay(day.date, { day: 'numeric' })}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="digest-panel digest-mood-panel">
                <div className="digest-panel-heading">
                  <div><span className="digest-eyebrow">САМОЧУВСТВИЕ</span><h3>Настроение</h3></div>
                </div>
                {moodTotal ? (
                  <div className="digest-mood-layout">
                    <div className="digest-mood-donut" style={{ background: createMoodGradient(digest.moods, moodTotal) }}>
                      <div><strong>{moodTotal}</strong><span>отметок</span></div>
                    </div>
                    <ul className="digest-mood-legend">
                      {moods.filter(([key]) => digest.moods[key]).map(([key, label, color]) => (
                        <li key={key}><span style={{ background: color }} /><span>{label}</span><strong>{digest.moods[key]}</strong></li>
                      ))}
                    </ul>
                  </div>
                ) : <p className="digest-empty">В этот период настроение не отмечалось.</p>}
              </section>

              <DigestRanking
                eyebrow="ТВОИ ПРОСТРАНСТВА"
                title="Дневники"
                items={digest.diaries}
                emptyText="Записи пока не распределены по дневникам."
                color="green"
              />
              <DigestRanking
                eyebrow="ЧАСТЫЕ ТЕМЫ"
                title="Теги"
                items={digest.tags}
                prefix="#"
                emptyText="Теги пока не встречались."
                color="rose"
              />
              <DigestChart
                title="Медиатека"
                items={[
                  { label: 'Фильмы', count: media.movies, icon: '🎬' },
                  { label: 'Книги', count: media.books, icon: '📚' },
                  { label: 'Треки дня', count: media.tracks, icon: '🎵' }
                ]}
                emptyText="Фильмы, книги и треки за период ещё не добавлялись."
              />
            </div>

            {media.highlights?.length > 0 && (
              <section className="digest-highlights">
                <div className="digest-panel-heading">
                  <div><span className="digest-eyebrow">ЛИЧНАЯ ПОЛКА</span><h3>Запомнилось за период</h3></div>
                </div>
                <div className="digest-highlight-list">
                  {media.highlights.map((item, index) => (
                    <DigestHighlight key={`${item.type}-${item.title}-${index}`} item={item} />
                  ))}
                </div>
              </section>
            )}

            <section className="digest-summary">
              <span aria-hidden="true">❝</span>
              <div><span className="digest-eyebrow">НЕБОЛЬШАЯ ЗАМЕТКА</span><p>{digest.summary}</p></div>
            </section>
          </div>
        )}
      </section>
    </div>
  )
}

function DigestChart({ title, items, emptyText }) {
  const maximum = Math.max(...items.map((item) => item.count), 1)
  const hasItems = items.some((item) => item.count > 0)

  return (
    <section className="digest-panel digest-chart">
      <div className="digest-panel-heading">
        <div><span className="digest-eyebrow">САУНДТРЕК И ИСТОРИИ</span><h3>{title}</h3></div>
      </div>
      {hasItems ? (
        <ul className="digest-chart-list">
          {items.map((item) => (
            <li key={item.label}>
              <span className="digest-chart-label"><span aria-hidden="true">{item.icon}</span>{item.label}</span>
              <span className="digest-chart-track"><span style={{ width: `${(item.count / maximum) * 100}%` }} /></span>
              <strong>{item.count}</strong>
            </li>
          ))}
        </ul>
      ) : <p className="digest-empty">{emptyText}</p>}
    </section>
  )
}

function DigestHighlight({ item }) {
  const [imageFailed, setImageFailed] = useState(false)

  return (
    <article className="digest-highlight-card">
      {item.coverUrl && !imageFailed ? (
        <img
          src={item.coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span className="digest-highlight-cover-placeholder" aria-hidden="true">{getMediaIcon(item.type)}</span>
      )}
      <div className="digest-highlight-info">
        <strong>{item.title}</strong>
        <span>{[item.subtitle, item.year].filter(Boolean).join(' · ') || item.type}</span>
        {item.rating && <span className="digest-highlight-rating" aria-label={`Оценка: ${item.rating} из 5`}>{'★'.repeat(item.rating)}</span>}
      </div>
    </article>
  )
}

function DigestRanking({ eyebrow, title, items, prefix = '', emptyText, color }) {
  const maximum = Math.max(...items.map((item) => item.count), 1)
  return (
    <section className={`digest-panel digest-ranking-panel is-${color}`}>
      <div className="digest-panel-heading">
        <div><span className="digest-eyebrow">{eyebrow}</span><h3>{title}</h3></div>
      </div>
      {items.length ? (
        <ol className="digest-ranking-list">
          {items.slice(0, 5).map((item, index) => (
            <li key={item.name}>
              <span className="digest-ranking-number">{String(index + 1).padStart(2, '0')}</span>
              <div className="digest-ranking-detail">
                <div><span>{prefix}{item.name}</span><strong>{item.count}</strong></div>
                <span className="digest-ranking-track"><span style={{ width: `${(item.count / maximum) * 100}%` }} /></span>
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="digest-empty">{emptyText}</p>}
    </section>
  )
}

export default DigestDialog

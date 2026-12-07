function dateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function getTodayKey() {
  const today = new Date()
  return dateKey(today.getFullYear(), today.getMonth(), today.getDate())
}

function WritingCalendar({ data = [], month, onMonthChange, onSelectDate }) {
  const [year, monthIndex] = month.split('-').map(Number)
  const firstDay = new Date(year, monthIndex - 1, 1)
  const daysInMonth = new Date(year, monthIndex, 0).getDate()
  const startOffset = (firstDay.getDay() + 6) % 7
  const today = getTodayKey()
  const counts = new Map(data.map((item) => [item.date, item.count]))
  const days = [
    ...Array.from({ length: startOffset }, (_, index) => ({ key: `empty-${index}`, day: null })),
    ...Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1
      return { key: dateKey(year, monthIndex - 1, day), day }
    })
  ]
  const monthTotal = data.reduce((total, item) => total + item.count, 0)
  const monthName = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
    .format(firstDay)
  const latestMonth = today.slice(0, 7)

  function changeMonth(offset) {
    const nextMonth = new Date(year, monthIndex - 1 + offset, 1)
    onMonthChange(dateKey(nextMonth.getFullYear(), nextMonth.getMonth(), 1).slice(0, 7))
  }

  return (
    <section className="calendar-section" aria-labelledby="calendar-heading">
      <div className="calendar-heading">
        <div>
          <h2 id="calendar-heading">Записи по месяцам</h2>
          <p>{monthName} · {monthTotal} {monthTotal === 1 ? 'запись' : 'записей'}</p>
        </div>
        <div className="calendar-month-controls">
          <button className="button button-secondary" type="button" onClick={() => changeMonth(-1)} aria-label="Предыдущий месяц">‹</button>
          <input
            type="month"
            value={month}
            max={latestMonth}
            onChange={(event) => {
              if (event.target.value) onMonthChange(event.target.value)
            }}
            aria-label="Выбрать месяц статистики"
          />
          <button
            className="button button-secondary"
            type="button"
            onClick={() => changeMonth(1)}
            disabled={month >= latestMonth}
            aria-label="Следующий месяц"
          >
            ›
          </button>
        </div>
      </div>
      <div className="calendar-month-scroll">
        <div className="calendar-month-grid" role="group" aria-label={`Записи за ${monthName}`}>
          {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((weekday) => (
            <span className="calendar-weekday" key={weekday}>{weekday}</span>
          ))}
          {days.map(({ key, day }) => {
            if (day === null) return <span className="calendar-day-empty" key={key} aria-hidden="true" />
            const date = dateKey(year, monthIndex - 1, day)
            const count = counts.get(date) ?? 0
            const isFuture = date > today
            return (
              <button
                className={`calendar-month-day${count ? ' has-entries' : ''}`}
                key={key}
                type="button"
                disabled={isFuture}
                title={`${date}: ${count} ${count === 1 ? 'запись' : 'записей'}`}
                aria-label={`${date}: ${count} ${count === 1 ? 'запись' : 'записей'}`}
                data-level={Math.min(count, 4)}
                onClick={() => onSelectDate(date)}
              >
                <span>{day}</span>
                {count > 0 && <small>{count}</small>}
              </button>
            )
          })}
        </div>
      </div>
      <p className="calendar-hint">Нажми на день, чтобы открыть записи за него.</p>
    </section>
  )
}

export default WritingCalendar

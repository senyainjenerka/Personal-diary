import { useState } from 'react'

function dateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function WritingCalendar({ data = [], selectedDate, onSelectDate }) {
  const [today] = useState(() => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    return date
  })
  const firstVisibleDate = new Date(today)
  firstVisibleDate.setDate(firstVisibleDate.getDate() - 364)
  const gridStart = new Date(firstVisibleDate)
  gridStart.setDate(gridStart.getDate() - gridStart.getDay())
  const counts = new Map(data.map((item) => [item.date, item.count]))
  const days = Array.from({ length: 53 * 7 }, (_, index) => {
    const date = new Date(gridStart)
    date.setDate(gridStart.getDate() + index)
    const key = dateKey(date)
    const isInRange = date >= firstVisibleDate && date <= today
    return {
      date: key,
      count: counts.get(key) ?? 0,
      isInRange,
      isFuture: date > today,
    }
  })

  return (
    <section className="calendar-section" aria-labelledby="calendar-heading">
      <div className="section-heading">
        <h2 id="calendar-heading">Календарь записей</h2>
        <p>Последние 365 дней</p>
      </div>
      <div className="calendar-scroll">
        <div className="writing-calendar" role="group" aria-label="Активность по дням за последние 365 дней">
          {days.map(({ date, count, isInRange, isFuture }) => (
            <button
              className={`calendar-day${count ? ' has-entries' : ''}${date === selectedDate ? ' selected' : ''}`}
              key={date}
              type="button"
              disabled={!isInRange || isFuture}
              title={`${date}: ${count} ${count === 1 ? 'запись' : 'записей'}`}
              aria-label={`${date}: ${count} ${count === 1 ? 'запись' : 'записей'}`}
              aria-pressed={date === selectedDate}
              data-level={Math.min(count, 4)}
              onClick={() => onSelectDate(date === selectedDate ? '' : date)}
            />
          ))}
        </div>
      </div>
      {selectedDate && (
        <button className="text-button calendar-clear" type="button" onClick={() => onSelectDate('')}>
          Сбросить дату {selectedDate}
        </button>
      )}
    </section>
  )
}

export default WritingCalendar

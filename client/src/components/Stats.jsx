const moodLabels = {
  happy: 'радостно',
  calm: 'спокойно',
  neutral: 'нейтрально',
  focused: 'сосредоточенно',
  excited: 'воодушевлённо',
  tired: 'устало',
  sad: 'грустно',
}

function Stats({ stats }) {
  const moodCounts = stats.byMood ?? {}
  const mostFrequentMood = Object.entries(moodCounts).sort(
    ([firstMood, firstCount], [secondMood, secondCount]) =>
      secondCount - firstCount || firstMood.localeCompare(secondMood, 'ru-RU'),
  )[0]?.[0]
  const items = [
    ['Записей', stats.total],
    ['Из них личных', stats.private ?? stats.privateCount],
    ['Публичных', stats.public ?? stats.publicCount],
    ['Слов написано', stats.words ?? stats.wordCount],
    ['Чаще всего', moodLabels[mostFrequentMood] ?? '—'],
  ]

  return (
    <section className="stats-section" aria-labelledby="stats-heading">
      <h2 id="stats-heading">На полях</h2>
      <ul className="stats-list">
        {items.map(([label, value]) => (
          <li key={label}><span>{label}:</span> <strong>{value}</strong></li>
        ))}
      </ul>
    </section>
  )
}

export default Stats

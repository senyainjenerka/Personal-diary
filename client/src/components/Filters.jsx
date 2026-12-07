function FilterFields({
  idPrefix,
  privacyFilter,
  onPrivacyFilterChange,
  sortBy,
  onSortChange,
  mood,
  onMoodChange,
  tag,
  onTagChange,
}) {
  return (
    <div className="filters-grid">
      <div className="field">
        <label htmlFor={`${idPrefix}-privacy`}>Приватность</label>
        <select
          id={`${idPrefix}-privacy`}
          value={privacyFilter}
          onChange={(event) => onPrivacyFilterChange(event.target.value)}
        >
          <option value="all">Все записи</option>
          <option value="private">Приватные</option>
          <option value="public">Публичные</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-sort`}>Сортировка</label>
        <select
          id={`${idPrefix}-sort`}
          value={sortBy}
          onChange={(event) => onSortChange(event.target.value)}
        >
          <option value="date-desc">Сначала новые</option>
          <option value="date-asc">Сначала старые</option>
          <option value="title">По названию А-Я</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-mood`}>Настроение</label>
        <select id={`${idPrefix}-mood`} value={mood} onChange={(event) => onMoodChange(event.target.value)}>
          <option value="">Любое</option>
          <option value="happy">Радостное</option>
          <option value="calm">Спокойное</option>
          <option value="neutral">Нейтральное</option>
          <option value="focused">Сосредоточенное</option>
          <option value="excited">Воодушевлённое</option>
          <option value="tired">Усталое</option>
          <option value="sad">Грустное</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-tag`}>Тег</label>
        <input
          id={`${idPrefix}-tag`}
          value={tag}
          onChange={(event) => onTagChange(event.target.value)}
          placeholder="Например, отдых"
        />
      </div>
    </div>
  )
}

function Filters(props) {
  const activeCount = [
    props.privacyFilter !== 'all',
    props.sortBy !== 'date-desc',
    Boolean(props.mood),
    Boolean(props.tag.trim()),
  ].filter(Boolean).length

  return (
    <div className="entries-toolbar-controls">
      <label className="entry-search">
        <span className="visually-hidden">Поиск по записям</span>
        <input
          type="search"
          value={props.search}
          onChange={(event) => props.onSearchChange(event.target.value)}
          placeholder="Поиск по записям…"
        />
      </label>
      <details className="entry-filter-details">
        <summary>Фильтры{activeCount ? ` · ${activeCount}` : ''}</summary>
        <div className="entry-filter-panel">
          <FilterFields idPrefix="entry-filter" {...props} />
        </div>
      </details>
    </div>
  )
}

export default Filters

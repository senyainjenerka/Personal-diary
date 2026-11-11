import { useCallback, useEffect, useMemo, useState } from 'react'
import useDebounce from '../hooks/useDebounce.js'
import useEntries from '../hooks/useEntries.js'
import { getErrorMessage } from '../api.js'
import useDiarySocket from '../hooks/useDiarySocket.js'
import EntryForm from './EntryForm.jsx'
import EntryItem from './EntryItem.jsx'
import Filters from './Filters.jsx'
import RandomEntryOverlay from './RandomEntryOverlay.jsx'
import Stats from './Stats.jsx'
import WritingCalendar from './WritingCalendar.jsx'
import ConnectionStatus from './ConnectionStatus.jsx'

function EntryManager() {
  const [editingId, setEditingId] = useState(null)
  const [search, setSearch] = useState('')
  const [privacyFilter, setPrivacyFilter] = useState('')
  const [sortBy, setSortBy] = useState('date-desc')
  const [mood, setMood] = useState('')
  const [tag, setTag] = useState('')
  const [selectedDate, setSelectedDate] = useState('')
  const [showRandomEntry, setShowRandomEntry] = useState(false)
  const [actionError, setActionError] = useState('')
  const debouncedSearch = useDebounce(search, 350)

  const filters = useMemo(() => ({
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(privacyFilter ? { isPrivate: privacyFilter === 'private' ? 'true' : 'false' } : {}),
    ...(sortBy ? { sort: sortBy } : {}),
    ...(mood ? { mood } : {}),
    ...(tag.trim() ? { tag: tag.trim() } : {}),
    ...(selectedDate ? { date: selectedDate } : {}),
  }), [debouncedSearch, mood, privacyFilter, selectedDate, sortBy, tag])

  const {
    entries,
    total,
    stats,
    isLoading,
    isLoadingMore,
    isRefreshing,
    error,
    statsError,
    reload,
    refreshStats,
    loadMore,
    addEntry,
    updateEntry,
    deleteEntry,
  } = useEntries(filters)
  const refreshDiary = useCallback(() => {
    void Promise.all([reload(), refreshStats()])
  }, [refreshStats, reload])
  const socketState = useDiarySocket(refreshDiary)
  const editingEntry = entries.find((entry) => entry.id === editingId) ?? null

  useEffect(() => {
    const previousTitle = document.title
    document.title = `Мой дневник (${total})`
    return () => { document.title = previousTitle }
  }, [total])

  const saveEntry = useCallback(async (entry) => {
    if (editingId === null) {
      await addEntry(entry)
      return
    }
    await updateEntry(editingId, entry)
    setEditingId(null)
  }, [addEntry, editingId, updateEntry])

  const removeEntry = useCallback(async (id) => {
    if (!window.confirm('Удалить эту запись? Это действие нельзя отменить.')) return
    setActionError('')
    try {
      await deleteEntry(id)
      setEditingId((previousId) => (previousId === id ? null : previousId))
    } catch (requestError) {
      setActionError(getErrorMessage(requestError))
    }
  }, [deleteEntry])

  const startEdit = useCallback((id) => {
    setEditingId(id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const cancelEdit = useCallback(() => setEditingId(null), [])

  const activeFilters = [
    search.trim() && ['Поиск', search, () => setSearch('')],
    privacyFilter && [privacyFilter === 'private' ? 'Личные' : 'Публичные', '', () => setPrivacyFilter('')],
    mood && ['Настроение', mood, () => setMood('')],
    tag.trim() && ['Тег', tag, () => setTag('')],
    selectedDate && ['Дата', selectedDate, () => setSelectedDate('')],
  ].filter(Boolean)

  return (
    <div className="diary-layout">
      <aside className="diary-sidebar" aria-label="Запись и инструменты дневника">
        <section className="form-section" aria-labelledby="form-heading">
          <div className="section-heading">
            <h2 id="form-heading">{editingEntry ? 'Правка страницы' : 'Новая страница'}</h2>
          </div>
          <EntryForm
            key={editingId ?? 'new'}
            entry={editingEntry}
            onSave={saveEntry}
            onCancel={cancelEdit}
          />
        </section>
        <Filters
          search={search}
          onSearchChange={setSearch}
          privacyFilter={privacyFilter || 'all'}
          onPrivacyFilterChange={(value) => setPrivacyFilter(value === 'all' ? '' : value)}
          sortBy={sortBy}
          onSortChange={setSortBy}
          mood={mood}
          onMoodChange={setMood}
          tag={tag}
          onTagChange={setTag}
        />
        {activeFilters.length > 0 && (
          <div className="filter-chips" aria-label="Активные фильтры">
            {activeFilters.map(([label, value, clear]) => (
              <button className="chip" type="button" onClick={clear} key={label}>
                {label}{value ? `: ${value}` : ''} ×
              </button>
            ))}
          </div>
        )}
        {stats && <Stats stats={stats} />}
        {statsError && <p className="form-error" role="status">{statsError}</p>}
        <WritingCalendar
          data={stats?.calendar}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
      </aside>

      <section className="diary-main" aria-labelledby="entries-heading">
        <ConnectionStatus {...socketState} />
        <div className="list-heading">
          <h2 id="entries-heading">Записи</h2>
          <div className="list-tools">
            <span className="counter-line">
              Показано <strong>{entries.length}</strong> из <strong>{total}</strong>
            </span>
            <button className="button button-secondary random-entry-button" type="button" onClick={() => setShowRandomEntry(true)}>
              Страница наугад
            </button>
          </div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        {isRefreshing && <p className="refreshing-state" role="status">Обновляю список…</p>}
        {isLoading ? (
          <div className="loading-state" role="status">Загружаю записи…</div>
        ) : entries.length === 0 ? (
          <div className="empty-state">
            <strong>
              {error
                ? 'Не удалось загрузить записи.'
                : total === 0 && activeFilters.length === 0
                  ? 'Страницы пока чистые.'
                  : 'Записей не найдено.'}
            </strong>
            {error ? (
              <button className="text-button" type="button" onClick={reload}>Попробовать ещё раз</button>
            ) : total === 0 && activeFilters.length === 0 ? (
              ' Добавьте первую запись в форму.'
            ) : (
              ' Попробуйте изменить фильтры.'
            )}
          </div>
        ) : (
          <>
            <div className="entry-list">
              {entries.map((entry) => (
                <EntryItem
                  key={entry.id}
                  entry={entry}
                  search={search}
                  onEdit={startEdit}
                  onDelete={removeEntry}
                />
              ))}
            </div>
            {entries.length < total && (
              <button
                className="button button-secondary load-more-button"
                type="button"
                onClick={loadMore}
                disabled={isLoadingMore}
              >
                {isLoadingMore ? 'Загружаю…' : 'Загрузить ещё'}
              </button>
            )}
          </>
        )}
      </section>
      {showRandomEntry && <RandomEntryOverlay onClose={() => setShowRandomEntry(false)} />}
    </div>
  )
}

export default EntryManager

import { useCallback, useEffect, useMemo, useState } from 'react'
import useDebounce from '../hooks/useDebounce.js'
import useEntries from '../hooks/useEntries.js'
import {
  createDiary,
  deleteDiary,
  fetchDiaries,
  fetchQuestion,
  fetchTrash,
  getErrorMessage,
  permanentlyDeleteEntry,
  restoreEntry,
  toggleBookmark,
  updateDiary,
} from '../api.js'
import useDiarySocket from '../hooks/useDiarySocket.js'
import EntryItem from './EntryItem.jsx'
import Filters from './Filters.jsx'
import RandomEntryOverlay from './RandomEntryOverlay.jsx'
import Stats from './Stats.jsx'
import WritingCalendar from './WritingCalendar.jsx'
import ConnectionStatus from './ConnectionStatus.jsx'
import EntryFormDialog from './EntryFormDialog.jsx'
import DayEntriesDialog from './DayEntriesDialog.jsx'
import EntryHistoryDialog from './EntryHistoryDialog.jsx'
import ActivityDialog from './ActivityDialog.jsx'
import DigestDialog from './DigestDialog.jsx'
import MindMap from './MindMap.jsx'
import PrintableBook from './PrintableBook.jsx'
import MediaShelf from './MediaShelf.jsx'
import QuickMediaDialog from './QuickMediaDialog.jsx'
import EntryDetailsDialog from './EntryDetailsDialog.jsx'
import ConfirmationDialog from './ConfirmationDialog.jsx'

function getToday() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function getCurrentMonth() {
  return getToday().slice(0, 7)
}

function EntryManager() {
  const [editingId, setEditingId] = useState(null)
  const [search, setSearch] = useState('')
  const [privacyFilter, setPrivacyFilter] = useState('')
  const [sortBy, setSortBy] = useState('date-desc')
  const [mood, setMood] = useState('')
  const [tag, setTag] = useState('')
  const [activePage, setActivePage] = useState('entries')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [statsMonth, setStatsMonth] = useState(getCurrentMonth)
  const [statsDay, setStatsDay] = useState('')
  const [focusedEntryId, setFocusedEntryId] = useState(null)
  const [activeView, setActiveView] = useState('all')
  const [selectedDiaryId, setSelectedDiaryId] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [showRandomEntry, setShowRandomEntry] = useState(false)
  const [showActivity, setShowActivity] = useState(false)
  const [showDigest, setShowDigest] = useState(false)
  const [showEntryForm, setShowEntryForm] = useState(false)
  const [showQuickMedia, setShowQuickMedia] = useState(false)
  const [detailsEntryId, setDetailsEntryId] = useState(null)
  const [diaryForm, setDiaryForm] = useState(null)
  const [pendingConfirmation, setPendingConfirmation] = useState(null)
  const [confirmationError, setConfirmationError] = useState('')
  const [isConfirming, setIsConfirming] = useState(false)
  const [mediaRefreshKey, setMediaRefreshKey] = useState(0)
  const [historyEntryId, setHistoryEntryId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [diaries, setDiaries] = useState([])
  const [archivedDiaries, setArchivedDiaries] = useState([])
  const [trashEntries, setTrashEntries] = useState([])
  const [trashLoading, setTrashLoading] = useState(true)
  const [trashError, setTrashError] = useState('')
  const [question, setQuestion] = useState(null)
  const [questionPrompt, setQuestionPrompt] = useState('')
  const [questionError, setQuestionError] = useState('')
  const debouncedSearch = useDebounce(search, 350)

  const filters = useMemo(() => ({
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(privacyFilter ? { isPrivate: privacyFilter === 'private' ? 'true' : 'false' } : {}),
    ...(sortBy ? { sort: sortBy } : {}),
    ...(mood ? { mood } : {}),
    ...(tag.trim() ? { tag: tag.trim() } : {}),
    ...(activeView === 'today' ? { date: getToday() } : {}),
    ...(activeView === 'bookmarks' ? { bookmarked: 'true' } : {}),
    ...(activeView === 'files' ? { hasPhotos: 'true' } : {}),
    ...(activeView === 'questionAnswers' ? { tag: 'вопрос-дня' } : {}),
    ...(activeView === 'diary' && selectedDiaryId ? { diaryId: selectedDiaryId } : {}),
    ...(focusedEntryId ? { entryId: focusedEntryId } : {}),
  }), [activeView, debouncedSearch, focusedEntryId, mood, privacyFilter, selectedDiaryId, sortBy, tag])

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

  const reloadDiaries = useCallback(async () => {
    const [active, archived] = await Promise.all([fetchDiaries(), fetchDiaries(true)])
    setDiaries(active)
    setArchivedDiaries(archived)
  }, [])

  const reloadTrash = useCallback(async () => {
    setTrashLoading(true)
    setTrashError('')
    try {
      setTrashEntries(await fetchTrash())
    } catch (requestError) {
      setTrashError(getErrorMessage(requestError))
    } finally {
      setTrashLoading(false)
    }
  }, [])

  const refreshDiary = useCallback(() => {
    void Promise.all([reload(), refreshStats(statsMonth), reloadDiaries(), reloadTrash()])
      .catch((requestError) => setActionError(getErrorMessage(requestError)))
  }, [refreshStats, reload, reloadDiaries, reloadTrash, statsMonth])
  const socketState = useDiarySocket(refreshDiary)
  const editingEntry = entries.find((entry) => entry.id === editingId) ?? null
  const selectedDiary = [...diaries, ...archivedDiaries].find((diary) => String(diary.id) === selectedDiaryId)
  const quickTags = useMemo(() => {
    const counts = new Map()
    for (const entry of entries) {
      for (const item of entry.tags ?? []) {
        const name = typeof item === 'string' ? item : item.name
        if (name) counts.set(name, (counts.get(name) || 0) + 1)
      }
    }
    return [...counts].map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
  }, [entries])

  useEffect(() => {
    void refreshStats(statsMonth)
  }, [refreshStats, statsMonth])

  useEffect(() => {
    if (activePage !== 'entries' || !focusedEntryId || isLoading) return
    document.getElementById(`entry-${focusedEntryId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [activePage, entries, focusedEntryId, isLoading])

  useEffect(() => {
    let isMounted = true
    Promise.all([fetchDiaries(), fetchDiaries(true)])
      .then(([active, archived]) => {
        if (!isMounted) return
        setDiaries(active)
        setArchivedDiaries(archived)
      })
      .catch((requestError) => {
        if (isMounted) setActionError(getErrorMessage(requestError))
      })
    fetchTrash()
      .then((entries) => {
        if (isMounted) setTrashEntries(entries)
      })
      .catch((requestError) => {
        if (isMounted) setTrashError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (isMounted) setTrashLoading(false)
      })
    fetchQuestion()
      .then((dailyQuestion) => {
        if (isMounted) {
          setQuestion(dailyQuestion)
          setQuestionError('')
        }
      })
      .catch((requestError) => {
        if (isMounted) setQuestionError(getErrorMessage(requestError))
      })
    return () => { isMounted = false }
  }, [])

  useEffect(() => {
    const previousTitle = document.title
    document.title = `Мой дневник (${total})`
    return () => { document.title = previousTitle }
  }, [total])

  const saveEntry = useCallback(async (entry) => {
    if (editingId === null) {
      await addEntry(entry, statsMonth)
      await refreshStats(statsMonth)
      setQuestionPrompt('')
      setShowEntryForm(false)
      void reloadDiaries().catch((requestError) => setActionError(getErrorMessage(requestError)))
      return
    }
    await updateEntry(editingId, entry, statsMonth)
    await refreshStats(statsMonth)
    setEditingId(null)
    setShowEntryForm(false)
    void reloadDiaries().catch((requestError) => setActionError(getErrorMessage(requestError)))
  }, [addEntry, editingId, refreshStats, reloadDiaries, statsMonth, updateEntry])

  const saveQuickMedia = useCallback(async (entry) => {
    await addEntry(entry, statsMonth)
    setMediaRefreshKey((previousKey) => previousKey + 1)
    void reloadDiaries().catch((requestError) => setActionError(getErrorMessage(requestError)))
  }, [addEntry, reloadDiaries, statsMonth])

  const removeEntry = useCallback((id) => {
    setConfirmationError('')
    setPendingConfirmation({ type: 'entry', id, permanent: false })
  }, [])

  const selectView = useCallback((view) => {
    setActivePage('entries')
    setActiveView(view)
    setMobileNavOpen(false)
    setFocusedEntryId(null)
    if (view === 'trash') void reloadTrash()
    setSelectedDiaryId('')
    setEditingId(null)
    setShowEntryForm(false)
  }, [reloadTrash, setMobileNavOpen, setActivePage])

  const selectDiary = useCallback((diary) => {
    setActivePage('entries')
    setActiveView('diary')
    setMobileNavOpen(false)
    setFocusedEntryId(null)
    setSelectedDiaryId(String(diary.id))
    setEditingId(null)
    setShowEntryForm(false)
  }, [setMobileNavOpen, setActivePage])

  const openMediaEntry = useCallback((entryId) => {
    setSearch('')
    setPrivacyFilter('')
    setMood('')
    setTag('')
    setActiveView('all')
    setSelectedDiaryId('')
    setFocusedEntryId(entryId)
    setActivePage('entries')
    setMobileNavOpen(false)
  }, [setActivePage, setMobileNavOpen])

  async function saveDiaryForm(event) {
    event.preventDefault()
    if (!diaryForm?.name.trim()) return
    setActionError('')
    try {
      if (diaryForm.type === 'create') {
        await createDiary({ name: diaryForm.name.trim() })
      } else {
        await updateDiary(diaryForm.diaryId, { name: diaryForm.name.trim() })
      }
      await reloadDiaries()
      setDiaryForm(null)
    } catch (requestError) {
      setActionError(getErrorMessage(requestError))
    }
  }

  async function handleToggleBookmark(id) {
    setActionError('')
    try {
      await toggleBookmark(id)
      await Promise.all([reload(), refreshStats(statsMonth)])
    } catch (requestError) {
      setActionError(getErrorMessage(requestError))
    }
  }

  async function handleArchiveDiary(diary) {
    setActionError('')
    try {
      await updateDiary(diary.id, { isArchived: !diary.isArchived })
      await reloadDiaries()
      if (!diary.isArchived && selectedDiaryId === String(diary.id)) selectView('all')
    } catch (requestError) {
      setActionError(getErrorMessage(requestError))
    }
  }

  function handleDeleteDiary(diary) {
    setConfirmationError('')
    setPendingConfirmation({ type: 'diary', diary })
  }

  async function confirmPendingAction() {
    if (!pendingConfirmation || isConfirming) return
    setIsConfirming(true)
    setConfirmationError('')
    try {
      if (pendingConfirmation.type === 'diary') {
        await deleteDiary(pendingConfirmation.diary.id)
        await reloadDiaries()
        if (selectedDiaryId === String(pendingConfirmation.diary.id)) selectView('all')
      } else if (pendingConfirmation.permanent) {
        await permanentlyDeleteEntry(pendingConfirmation.id)
        await reloadTrash()
      } else {
        await deleteEntry(pendingConfirmation.id, statsMonth)
        await refreshStats(statsMonth)
        setEditingId((previousId) => (previousId === pendingConfirmation.id ? null : previousId))
        void reloadDiaries().catch((requestError) => setActionError(getErrorMessage(requestError)))
        void reloadTrash()
      }
      setPendingConfirmation(null)
    } catch (requestError) {
      setConfirmationError(getErrorMessage(requestError))
    } finally {
      setIsConfirming(false)
    }
  }

  async function handleRestoreEntry(id) {
    setActionError('')
    try {
      await restoreEntry(id)
      await Promise.all([reloadTrash(), reload(), refreshStats(statsMonth)])
      void reloadDiaries().catch((requestError) => setActionError(getErrorMessage(requestError)))
    } catch (requestError) {
      setTrashError(getErrorMessage(requestError))
    }
  }

  function handlePermanentDelete(id) {
    setConfirmationError('')
    setPendingConfirmation({ type: 'entry', id, permanent: true })
  }

  async function handleRevisionRestored() {
    setHistoryEntryId(null)
    await Promise.all([reload(), refreshStats(statsMonth)])
  }

  const startEdit = useCallback((id) => {
    setEditingId(id)
    setQuestionPrompt('')
    setShowEntryForm(true)
  }, [])

  const startCreate = useCallback((prompt = '') => {
    setActivePage('entries')
    setEditingId(null)
    setQuestionPrompt(prompt)
    setMobileNavOpen(false)
    setShowEntryForm(true)
  }, [setActivePage, setMobileNavOpen])

  const closeEntryForm = useCallback(() => {
    setEditingId(null)
    setQuestionPrompt('')
    setShowEntryForm(false)
  }, [])

  const activeFilters = [
    focusedEntryId && ['Выбранная запись', '', () => setFocusedEntryId(null)],
    search.trim() && ['Поиск', search, () => {
      setFocusedEntryId(null)
      setSearch('')
    }],
    privacyFilter && [privacyFilter === 'private' ? 'Личные' : 'Публичные', '', () => {
      setFocusedEntryId(null)
      setPrivacyFilter('')
    }],
    mood && ['Настроение', mood, () => {
      setFocusedEntryId(null)
      setMood('')
    }],
    tag.trim() && ['Тег', tag, () => {
      setFocusedEntryId(null)
      setTag('')
    }],
  ].filter(Boolean)

  const heading = activeView === 'trash'
    ? 'Корзина'
    : activeView === 'diary'
      ? selectedDiary?.name || 'Дневник'
      : activeView === 'bookmarks'
        ? 'Закладки'
        : activeView === 'files'
          ? 'Файлы'
          : activeView === 'today'
            ? 'Сегодня'
              : activeView === 'questionAnswers'
                ? 'Ответы на вопросы дня'
                : 'Записи'

  return (
    <>
      <nav className="workspace-tabs" aria-label="Страницы дневника">
        <button
          className={`button button-secondary${activePage === 'entries' ? ' workspace-tab-active' : ''}`}
          type="button"
          aria-current={activePage === 'entries' ? 'page' : undefined}
          onClick={() => { setActivePage('entries'); setMobileNavOpen(false) }}
        >
          Записи
        </button>
        <button
          className={`button button-secondary${activePage === 'insights' ? ' workspace-tab-active' : ''}`}
          type="button"
          aria-current={activePage === 'insights' ? 'page' : undefined}
          onClick={() => { setActivePage('insights'); setMobileNavOpen(false) }}
        >
          Статистика и PDF
        </button>
        <button
          className={`button button-secondary${activePage === 'mindMap' ? ' workspace-tab-active' : ''}`}
          type="button"
          aria-current={activePage === 'mindMap' ? 'page' : undefined}
          onClick={() => { setActivePage('mindMap'); setMobileNavOpen(false) }}
        >
          Карта мыслей
        </button>
      </nav>
      {activePage === 'media' ? (
          <section className="insights-page" aria-label="Медиатека">
            <MediaShelf
              refreshKey={mediaRefreshKey}
              onSelectEntry={openMediaEntry}
              onCreateMedia={() => setShowQuickMedia(true)}
            />
          </section>
      ) : activePage === 'mindMap' ? (
          <section className="insights-page" aria-labelledby="mind-map-heading">
            <div className="insights-heading">
              <div>
                <h2 id="mind-map-heading">Карта мыслей</h2>
                <p>Связи между дневниками, тегами, местами и записями.</p>
              </div>
            </div>
            <MindMap onOpenEntry={setDetailsEntryId} />
          </section>
      ) : activePage === 'insights' ? (
          <section className="insights-page" aria-labelledby="insights-heading">
            <div className="insights-heading">
              <div>
                <h2 id="insights-heading">Статистика и книга воспоминаний</h2>
                <p>Посмотри на свои записи и подготовь печатную книгу.</p>
              </div>
              <div className="insights-actions">
                <button className="button button-secondary" type="button" onClick={() => setShowDigest(true)}>Итоги недели</button>
                <button className="button button-secondary" type="button" onClick={() => setShowActivity(true)}>История активности</button>
              </div>
            </div>
            {statsError && <p className="form-error" role="status">{statsError}</p>}
            <div className="insights-grid">
              {stats ? <Stats stats={stats} /> : <p className="loading-state" role="status">Загружаю статистику…</p>}
              <WritingCalendar
                data={stats?.calendar}
                month={statsMonth}
                onMonthChange={setStatsMonth}
                onSelectDate={setStatsDay}
              />
            </div>
            <PrintableBook diaries={diaries} />
          </section>
      ) : (
      <div className="diary-layout">
        <aside className={`diary-sidebar${mobileNavOpen ? ' mobile-open' : ''}`} aria-label="Навигация и инструменты дневника">
          <button
            className="sidebar-toggle"
            type="button"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            {mobileNavOpen ? '× Свернуть разделы' : `☰ Разделы · ${heading}`}
          </button>
          <nav className="diary-navigation" aria-label="Разделы дневника">
            <h2>Быстрый доступ</h2>
            <button type="button" className={activeView === 'today' ? 'navigation-active' : ''} onClick={() => selectView('today')}>
              Сегодня <span>{stats?.today ?? 0}</span>
            </button>
            <button type="button" className={activeView === 'all' ? 'navigation-active' : ''} onClick={() => selectView('all')}>
              Все записи <span>{stats?.total ?? 0}</span>
            </button>
            <button type="button" className={activeView === 'bookmarks' ? 'navigation-active' : ''} onClick={() => selectView('bookmarks')}>
              Закладки <span>{stats?.bookmarked ?? 0}</span>
            </button>
            <button type="button" className={activeView === 'files' ? 'navigation-active' : ''} onClick={() => selectView('files')}>
              Файлы <span>{stats?.withPhotos ?? 0}</span>
            </button>
            <button type="button" className={activeView === 'questionAnswers' ? 'navigation-active' : ''} onClick={() => selectView('questionAnswers')}>
              Ответы на вопросы дня <span>{stats?.questionAnswers ?? 0}</span>
            </button>
            <button type="button" className={activePage === 'media' ? 'navigation-active' : ''} onClick={() => { setActivePage('media'); setMobileNavOpen(false) }}>
              🎞️ Медиатека
            </button>
            <div className="diary-navigation-heading">
              <h2>Дневники</h2>
              <button
                className="text-button"
                type="button"
                onClick={() => setDiaryForm({ type: 'create', name: '' })}
              >
                + Добавить
              </button>
            </div>
            {diaryForm && (
              <form className="diary-inline-form" onSubmit={saveDiaryForm}>
                <label className="visually-hidden" htmlFor="diary-inline-name">
                  {diaryForm.type === 'create' ? 'Название нового дневника' : 'Новое название дневника'}
                </label>
                <input
                  id="diary-inline-name"
                  autoFocus
                  maxLength={60}
                  required
                  value={diaryForm.name}
                  placeholder="Название дневника"
                  onChange={(event) => setDiaryForm((current) => ({ ...current, name: event.target.value }))}
                />
                <div>
                  <button className="text-button" type="submit">Сохранить</button>
                  <button className="text-button" type="button" onClick={() => setDiaryForm(null)}>Отмена</button>
                </div>
              </form>
            )}
            <ul className="diary-navigation-list">
              {diaries.map((diary) => (
                <li key={diary.id}>
                  <button
                    className={activeView === 'diary' && selectedDiaryId === String(diary.id) ? 'navigation-active' : ''}
                    type="button"
                    onClick={() => selectDiary(diary)}
                  >
                    {diary.icon} {diary.name} <span>{diary.entryCount}</span>
                  </button>
                  <div className="diary-navigation-actions">
                    <button
                      className="diary-edit-button"
                      type="button"
                      onClick={() => setDiaryForm({ type: 'rename', diaryId: String(diary.id), name: diary.name })}
                      aria-label={`Переименовать ${diary.name}`}
                    >
                      ✎
                    </button>
                    <button className="diary-edit-button diary-delete-button" type="button" onClick={() => handleDeleteDiary(diary)} aria-label={`Удалить ${diary.name}`}>×</button>
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setShowArchived((show) => !show)}>
              Архив <span>{archivedDiaries.length}</span>
            </button>
            {showArchived && (
              <ul className="diary-navigation-list archived-list">
                {archivedDiaries.map((diary) => (
                  <li key={diary.id}>
                    <button type="button" onClick={() => selectDiary(diary)}>
                      {diary.icon} {diary.name} <span>{diary.entryCount}</span>
                    </button>
                    <div className="diary-navigation-actions">
                      <button className="diary-edit-button" type="button" onClick={() => handleArchiveDiary(diary)} aria-label={`Вернуть ${diary.name} из архива`}>↩</button>
                      <button className="diary-edit-button diary-delete-button" type="button" onClick={() => handleDeleteDiary(diary)} aria-label={`Удалить ${diary.name}`}>×</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className={activeView === 'trash' ? 'navigation-active' : ''} onClick={() => selectView('trash')}>
              Корзина <span>{trashEntries.length}</span>
            </button>
          </nav>
        </aside>

        <section className="diary-main" aria-labelledby="entries-heading">
          <ConnectionStatus {...socketState} />
          <div className="entries-toolbar">
            <div className="list-heading">
              <h2 id="entries-heading">{heading}</h2>
              <div className="list-tools">
                {activeView !== 'trash' && <span className="counter-line">Показано <strong>{entries.length}</strong> из <strong>{total}</strong></span>}
                {activeView !== 'trash' && (
                  <button className="button button-secondary quick-media-open-button" type="button" onClick={() => setShowQuickMedia(true)}>
                    + Медиа-отметка
                  </button>
                )}
                {activeView !== 'trash' && (
                  <button className="button button-primary desktop-new-entry-button" type="button" onClick={() => startCreate()}>
                    Новая запись
                  </button>
                )}
                {focusedEntryId && (
                  <button className="button button-secondary" type="button" onClick={() => setFocusedEntryId(null)}>
                    Показать все записи
                  </button>
                )}
              </div>
            </div>
            {activeView !== 'trash' && (
              <Filters
                search={search}
                onSearchChange={(value) => {
                  setFocusedEntryId(null)
                  setSearch(value)
                }}
                privacyFilter={privacyFilter || 'all'}
                onPrivacyFilterChange={(value) => {
                  setFocusedEntryId(null)
                  setPrivacyFilter(value === 'all' ? '' : value)
                }}
                sortBy={sortBy}
                onSortChange={(value) => {
                  setFocusedEntryId(null)
                  setSortBy(value)
                }}
                mood={mood}
                onMoodChange={(value) => {
                  setFocusedEntryId(null)
                  setMood(value)
                }}
                tag={tag}
                onTagChange={(value) => {
                  setFocusedEntryId(null)
                  setTag(value)
                }}
              />
            )}
          </div>
          {activeFilters.length > 0 && (
            <div className="filter-chips" aria-label="Активные фильтры">
              {activeFilters.map(([label, value, clear]) => (
                <button className="chip" type="button" onClick={clear} key={label}>
                  {label}{value ? `: ${value}` : ''} ×
                </button>
              ))}
            </div>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          {actionError && <p className="form-error" role="alert">{actionError}</p>}
          {activeView !== 'trash' && (
            <button className="button button-primary mobile-new-entry-button" type="button" onClick={() => startCreate()}>
              + Новая запись
            </button>
          )}
          {activeView === 'trash' ? (
            <>
              {trashError && <p className="form-error" role="alert">{trashError}</p>}
              {trashLoading ? <p className="loading-state" role="status">Загружаю корзину…</p> : trashEntries.length === 0 ? (
                <p className="empty-state">Корзина пуста.</p>
              ) : (
                <div className="entry-list">
                  {trashEntries.map((entry) => (
                    <article className="entry-sheet" key={entry.id}>
                      <div className="entry-body">
                        <time dateTime={entry.deletedAt}>Удалено {new Date(entry.deletedAt).toLocaleDateString('ru-RU')}</time>
                        <h3>{entry.title}</h3>
                        <p className="entry-content">{entry.content}</p>
                        <div className="entry-actions">
                          <button className="text-button" type="button" onClick={() => handleRestoreEntry(entry.id)}>Восстановить</button>
                          <button className="text-button delete-button" type="button" onClick={() => handlePermanentDelete(entry.id)}>Удалить навсегда</button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : isLoading ? (
            <div className="loading-state" role="status">Загружаю записи…</div>
          ) : entries.length === 0 ? (
            <div className="empty-state">
              <strong>{error ? 'Не удалось загрузить записи.' : total === 0 && activeFilters.length === 0 && activeView === 'all' ? 'Страницы пока чистые.' : 'Записей не найдено.'}</strong>
              {error ? (
                <button className="text-button" type="button" onClick={reload}>Попробовать ещё раз</button>
              ) : total === 0 && activeFilters.length === 0 && activeView === 'all' ? (
                ' Добавьте первую запись в форму.'
              ) : (
                ' Попробуйте изменить фильтры.'
              )}
            </div>
          ) : (
            <>
              {isRefreshing && <p className="refreshing-state" role="status">Обновляю список…</p>}
              <div className="entry-list">
                {entries.map((entry) => (
                  <EntryItem
                    key={entry.id}
                    id={`entry-${entry.id}`}
                    entry={entry}
                    isHighlighted={entry.id === focusedEntryId}
                    search={search}
                    onEdit={startEdit}
                    onDelete={removeEntry}
                    onToggleBookmark={handleToggleBookmark}
                    onHistory={setHistoryEntryId}
                  />
                ))}
              </div>
              {entries.length < total && (
                <button className="button button-secondary load-more-button" type="button" onClick={loadMore} disabled={isLoadingMore}>
                  {isLoadingMore ? 'Загружаю…' : 'Загрузить ещё'}
                </button>
              )}
            </>
          )}
        </section>
        <aside className="diary-side-notes" aria-label="На полях">
          {(question?.question || questionError) && (
            <section className="question-card">
              <p className="section-kicker">Вопрос дня</p>
              {question?.question && <p>{question.question}</p>}
              {questionError && <p className="form-error" role="status">{questionError}</p>}
              {question?.question && (
                <button className="button button-secondary" type="button" onClick={() => startCreate(question.question)}>
                  Ответить
                </button>
              )}
            </section>
          )}
          <section className="side-note-card">
            <p className="section-kicker">Вернуться к моменту</p>
            <button className="button button-secondary" type="button" onClick={() => setShowRandomEntry(true)}>
              Страница наугад
            </button>
          </section>
          <section className="side-note-card month-note">
            <p className="section-kicker">Этот месяц</p>
            <strong>{stats?.calendar?.reduce((sum, day) => sum + day.count, 0) ?? 0}</strong>
            <span>записей · {new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(new Date(`${statsMonth}-01T00:00:00.000Z`))}</span>
          </section>
          <section className="side-note-card quick-tags">
            <p className="section-kicker">Быстрые теги</p>
            {quickTags.length ? quickTags.map((item) => (
              <button
                className="chip"
                type="button"
                key={item.name}
                onClick={() => {
                  setFocusedEntryId(null)
                  setTag(item.name)
                }}
              >
                #{item.name}
              </button>
            )) : <span className="side-note-muted">Теги появятся здесь.</span>}
          </section>
        </aside>
      </div>
      )}
      {showEntryForm && (
        <EntryFormDialog
          title={editingEntry ? 'Редактировать запись' : questionPrompt ? 'Ответ на вопрос дня' : 'Новая запись'}
          entry={editingEntry}
          diaries={editingEntry?.diary?.isArchived ? [...diaries, editingEntry.diary] : diaries}
          prompt={questionPrompt}
          initialTags={questionPrompt ? 'вопрос-дня' : ''}
          onSave={saveEntry}
          onClose={closeEntryForm}
        />
      )}
      {showQuickMedia && (
        <QuickMediaDialog
          diaries={diaries}
          onSave={saveQuickMedia}
          onClose={() => setShowQuickMedia(false)}
        />
      )}
      {detailsEntryId !== null && (
        <EntryDetailsDialog key={detailsEntryId} entryId={detailsEntryId} onClose={() => setDetailsEntryId(null)} />
      )}
      {statsDay && <DayEntriesDialog date={statsDay} onClose={() => setStatsDay('')} />}
      {showRandomEntry && <RandomEntryOverlay onClose={() => setShowRandomEntry(false)} />}
      {showActivity && <ActivityDialog onClose={() => setShowActivity(false)} />}
      {showDigest && <DigestDialog onClose={() => setShowDigest(false)} />}
      {historyEntryId !== null && (
        <EntryHistoryDialog
          entryId={historyEntryId}
          entry={entries.find((entry) => entry.id === historyEntryId)}
          onClose={() => setHistoryEntryId(null)}
          onRestored={handleRevisionRestored}
        />
      )}
      {pendingConfirmation && (
        <ConfirmationDialog
          title={pendingConfirmation.type === 'diary'
            ? 'Удалить дневник?'
            : pendingConfirmation.permanent
              ? 'Удалить запись навсегда?'
              : 'Переместить запись в корзину?'}
          message={pendingConfirmation.type === 'diary'
            ? `Дневник «${pendingConfirmation.diary.name}» будет удалён. Его записи сохранятся без дневника.`
            : pendingConfirmation.permanent
              ? 'Запись будет удалена окончательно. Это действие нельзя отменить.'
              : 'Запись можно будет восстановить из корзины.'}
          confirmLabel={pendingConfirmation.type === 'diary' || pendingConfirmation.permanent ? 'Удалить' : 'В корзину'}
          isSubmitting={isConfirming}
          error={confirmationError}
          onConfirm={confirmPendingAction}
          onClose={() => {
            if (!isConfirming) setPendingConfirmation(null)
          }}
        />
      )}
    </>
  )
}

export default EntryManager

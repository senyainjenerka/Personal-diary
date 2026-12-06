import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createEntry as requestCreateEntry,
  deleteEntry as requestDeleteEntry,
  fetchEntries,
  fetchStats,
  getErrorMessage,
  updateEntry as requestUpdateEntry,
} from '../api.js'

const PAGE_SIZE = 5

function getLocalDate() {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getLocalMonth() {
  return getLocalDate().slice(0, 7)
}

function matchesFilters(entry, filters) {
  if (filters.search) {
    const search = filters.search.toLocaleLowerCase('ru-RU')
    const text = [entry.title, entry.content, entry.location].join(' ').toLocaleLowerCase('ru-RU')
    if (!text.includes(search)) return false
  }
  if (filters.tag && !entry.tags.includes(filters.tag)) return false
  if (filters.mood && entry.mood !== filters.mood) return false
  if (filters.isPrivate !== undefined && entry.isPrivate !== (filters.isPrivate === 'true')) return false
  if (filters.date && entry.date !== filters.date) return false
  if (filters.bookmarked === 'true' && !entry.isBookmarked) return false
  if (filters.hasPhotos === 'true' && entry.photos.length === 0) return false
  if (filters.entryId && String(entry.id) !== String(filters.entryId)) return false
  if (filters.diaryId && String(entry.diaryId) !== String(filters.diaryId)) return false
  return true
}

function sortEntries(entries, sort) {
  return [...entries].sort((first, second) => {
    if (sort === 'title') return first.title.localeCompare(second.title, 'ru-RU')
    const dateOrder = first.date.localeCompare(second.date)
    if (dateOrder !== 0) return sort === 'date-asc' ? dateOrder : -dateOrder
    return sort === 'date-asc' ? first.id - second.id : second.id - first.id
  })
}

export default function useEntries(filters) {
  const [entries, setEntries] = useState([])
  const [total, setTotal] = useState(0)
  const [stats, setStats] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [statsError, setStatsError] = useState('')
  const abortControllerRef = useRef(null)
  const hasLoadedRef = useRef(false)

  const loadEntries = useCallback(async (offset = 0, append = false) => {
    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    if (append) setIsLoadingMore(true)
    else if (!hasLoadedRef.current) setIsLoading(true)
    else setIsRefreshing(true)
    setError('')

    try {
      const response = await fetchEntries({ limit: PAGE_SIZE, offset, ...filters }, controller.signal)
      if (append) {
        setEntries((previous) => {
          const knownIds = new Set(previous.map((entry) => entry.id))
          return [...previous, ...response.data.filter((entry) => !knownIds.has(entry.id))]
        })
      } else {
        setEntries(response.data)
      }
      setTotal(response.total)
      hasLoadedRef.current = true
    } catch (requestError) {
      if (requestError.name !== 'CanceledError' && requestError.code !== 'ERR_CANCELED') {
        setError(getErrorMessage(requestError))
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false)
        setIsLoadingMore(false)
        setIsRefreshing(false)
      }
    }
  }, [filters])

  const refreshStats = useCallback(async (month = getLocalMonth()) => {
    try {
      setStats(await fetchStats(getLocalDate(), month))
      setStatsError('')
    } catch (requestError) {
      setStatsError(getErrorMessage(requestError))
    }
  }, [])

  useEffect(() => {
    const startupTimer = window.setTimeout(() => {
      loadEntries()
    }, 0)
    return () => {
      window.clearTimeout(startupTimer)
      abortControllerRef.current?.abort()
    }
  }, [loadEntries])

  const reload = useCallback(() => loadEntries(), [loadEntries])

  const addEntry = useCallback(async (entry, statsMonth) => {
    const temporaryId = `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const optimisticEntry = { ...entry, id: temporaryId, _pending: true }
    const isVisible = matchesFilters(optimisticEntry, filters)
    if (isVisible) {
      setEntries((previous) => sortEntries([...previous, optimisticEntry], filters.sort))
      setTotal((previous) => previous + 1)
    }

    try {
      const savedEntry = await requestCreateEntry(entry)
      const savedIsVisible = matchesFilters(savedEntry, filters)
      setEntries((previous) => {
        const withoutTemporary = previous.filter((item) => item.id !== temporaryId)
        return savedIsVisible
          ? sortEntries([...withoutTemporary, savedEntry], filters.sort)
          : withoutTemporary
      })
      if (savedIsVisible !== isVisible) {
        setTotal((previous) => Math.max(0, previous + (savedIsVisible ? 1 : -1)))
      }
    } catch (error) {
      if (isVisible) {
        setEntries((previous) => previous.filter((item) => item.id !== temporaryId))
        setTotal((previous) => Math.max(0, previous - 1))
      }
      throw error
    }

    await Promise.all([loadEntries(), refreshStats(statsMonth)])
  }, [filters, loadEntries, refreshStats])

  const updateEntry = useCallback(async (id, entry, statsMonth) => {
    const previousEntry = entries.find((item) => item.id === id)
    const previousIndex = entries.findIndex((item) => item.id === id)
    const optimisticEntry = { ...previousEntry, ...entry, id, _pending: true }
    const wasVisible = Boolean(previousEntry)
    const isVisible = matchesFilters(optimisticEntry, filters)

    if (wasVisible) {
      setEntries((previous) => {
        const withoutOld = previous.filter((item) => item.id !== id)
        return isVisible
          ? sortEntries([...withoutOld, optimisticEntry], filters.sort)
          : withoutOld
      })
      if (!isVisible) setTotal((previous) => Math.max(0, previous - 1))
    }

    let savedEntry
    try {
      savedEntry = await requestUpdateEntry(id, entry)
    } catch (error) {
      if (wasVisible) {
        setEntries((previous) => {
          const restored = [...previous]
          restored.splice(Math.min(previousIndex, restored.length), 0, previousEntry)
          return restored
        })
        if (!isVisible) setTotal((previous) => previous + 1)
      }
      throw error
    }

    const savedIsVisible = matchesFilters(savedEntry, filters)
    if (wasVisible) {
      setEntries((previous) => {
        const withoutOptimistic = previous.filter((item) => item.id !== id)
        return savedIsVisible
          ? sortEntries([...withoutOptimistic, savedEntry], filters.sort)
          : withoutOptimistic
      })
      if (savedIsVisible !== isVisible) {
        setTotal((previous) => Math.max(0, previous + (savedIsVisible ? 1 : -1)))
      }
    }

    await Promise.all([loadEntries(), refreshStats(statsMonth)])
  }, [entries, filters, loadEntries, refreshStats])

  const removeEntry = useCallback(async (id, statsMonth) => {
    const previousIndex = entries.findIndex((item) => item.id === id)
    const previousEntry = entries[previousIndex]
    if (previousEntry) {
      setEntries((previous) => previous.filter((item) => item.id !== id))
      setTotal((previous) => Math.max(0, previous - 1))
    }

    try {
      await requestDeleteEntry(id)
    } catch (error) {
      if (previousEntry) {
        setEntries((previous) => {
          const restored = [...previous]
          restored.splice(Math.min(previousIndex, restored.length), 0, previousEntry)
          return restored
        })
        setTotal((previous) => previous + 1)
      }
      throw error
    }

    await Promise.all([loadEntries(), refreshStats(statsMonth)])
  }, [entries, loadEntries, refreshStats])

  const loadMore = useCallback(() => {
    if (!isLoadingMore && entries.length < total) loadEntries(entries.length, true)
  }, [entries.length, isLoadingMore, loadEntries, total])

  return {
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
    deleteEntry: removeEntry,
  }
}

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

  const refreshStats = useCallback(async () => {
    try {
      setStats(await fetchStats())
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

  useEffect(() => {
    const startupTimer = window.setTimeout(refreshStats, 0)
    return () => window.clearTimeout(startupTimer)
  }, [refreshStats])

  const reload = useCallback(() => loadEntries(), [loadEntries])

  const addEntry = useCallback(async (entry) => {
    await requestCreateEntry(entry)
    await Promise.all([loadEntries(), refreshStats()])
  }, [loadEntries, refreshStats])

  const updateEntry = useCallback(async (id, entry) => {
    await requestUpdateEntry(id, entry)
    await Promise.all([loadEntries(), refreshStats()])
  }, [loadEntries, refreshStats])

  const removeEntry = useCallback(async (id) => {
    await requestDeleteEntry(id)
    await Promise.all([loadEntries(), refreshStats()])
  }, [loadEntries, refreshStats])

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
    loadMore,
    addEntry,
    updateEntry,
    deleteEntry: removeEntry,
  }
}

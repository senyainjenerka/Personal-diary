import { useEffect, useState } from 'react'
import { fetchExportEntries, fileUrl, getErrorMessage } from '../api.js'
import { getEntryDisplayTitle } from '../utils/mediaDisplay.js'

function PrintableBook({ diaries }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [diaryId, setDiaryId] = useState('')
  const [book, setBook] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (!book) return undefined
    let isCancelled = false
    async function waitForPhotosAndPrint() {
      const photoUrls = book.entries.flatMap((entry) => entry.photos.map(fileUrl))
      await Promise.all(photoUrls.map((url) => new Promise((resolve) => {
        const image = new Image()
        image.onload = resolve
        image.onerror = resolve
        image.src = url
      })))
      if (!isCancelled) window.print()
    }
    void waitForPhotosAndPrint()
    return () => { isCancelled = true }
  }, [book])

  async function createBook() {
    setIsLoading(true)
    setError('')
    try {
      const params = {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(diaryId ? { diaryId } : {}),
      }
      const entries = await fetchExportEntries(params)
      setBook({
        entries,
        title: diaries.find((diary) => String(diary.id) === diaryId)?.name || 'Мой дневник',
        from,
        to,
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      <section className="export-section" aria-labelledby="export-heading">
        <h2 id="export-heading">Книга воспоминаний</h2>
        <label>С даты <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>По дату <input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
        <label>
          Дневник
          <select value={diaryId} onChange={(event) => setDiaryId(event.target.value)}>
            <option value="">Все дневники</option>
            {diaries.map((diary) => <option key={diary.id} value={diary.id}>{diary.name}</option>)}
          </select>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-secondary" type="button" onClick={createBook} disabled={isLoading}>
          {isLoading ? 'Подготавливаю…' : 'Скачать PDF-книгу'}
        </button>
      </section>
      {book && (
        <section className="print-book" aria-label="Книга воспоминаний">
          <header className="print-cover">
            <p>Личный дневник</p>
            <h1>{book.title}</h1>
            <p>{book.from || 'Все даты'} — {book.to || 'сегодня'}</p>
          </header>
          {book.entries.map((entry) => (
            <article className="print-entry" key={entry.id}>
              <time dateTime={entry.date}>{entry.date}</time>
              <h2>{getEntryDisplayTitle(entry)}</h2>
              {entry.mood && <span className="mood-stamp">{entry.mood}</span>}
              {entry.content && <p>{entry.content}</p>}
              {entry.tags.length > 0 && <p>{entry.tags.map((tag) => `#${tag}`).join(' ')}</p>}
              {entry.mediaItems?.length > 0 && (
                <p className="print-media-items">
                  {entry.mediaItems.map((item) => (
                    <span key={item.id ?? `${item.type}-${item.externalId}`}>
                      {item.type === 'movie' ? '🎬' : item.type === 'book' ? '📚' : '🎵'} {item.title}
                      {item.rating ? ` · ${'★'.repeat(item.rating)}` : ''}
                    </span>
                  ))}
                </p>
              )}
              {entry.photos.map((photo) => <img src={fileUrl(photo)} alt="" key={photo} />)}
            </article>
          ))}
        </section>
      )}
    </>
  )
}

export default PrintableBook

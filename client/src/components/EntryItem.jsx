import { memo } from 'react'
import PhotoGallery from './PhotoGallery.jsx'
import MediaAttachmentCard from './MediaAttachmentCard.jsx'
import { getEntryDisplayTitle, getMediaActionLabel, getMediaIcon } from '../utils/mediaDisplay.js'

const moodLabels = {
  happy: 'радостно',
  calm: 'спокойно',
  neutral: 'нейтрально',
  focused: 'сосредоточенно',
  excited: 'воодушевлённо',
  tired: 'устало',
  sad: 'грустно',
}

const moodColors = {
  happy: '#f2b44e',
  calm: '#8fc2a1',
  neutral: '#cfd6cd',
  focused: '#5f9ea5',
  excited: '#ef8aa6',
  tired: '#b3a3c9',
  sad: '#7d94ad',
}

function formatDate(date) {
  const value = new Date(`${date}T00:00:00`)
  return {
    weekday: new Intl.DateTimeFormat('ru-RU', { weekday: 'long' }).format(value),
    date: new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(value),
  }
}

function highlightText(text, query) {
  const searchTerm = query.trim()
  if (!searchTerm) return text

  const escapedQuery = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escapedQuery})`, 'giu'))
  return parts.map((part, index) =>
    part.toLocaleLowerCase('ru-RU') === searchTerm.toLocaleLowerCase('ru-RU')
      ? <mark key={`${index}-${part}`}>{part}</mark>
      : part,
  )
}

function EntryItem({ id, entry, search, isHighlighted, onEdit, onDelete, onToggleBookmark, onHistory, readOnly = false }) {
  const formattedDate = formatDate(entry.date)
  const isMediaLog = !entry.title && entry.mediaItems?.length > 0
  const mediaItem = entry.mediaItems?.[0]

  return (
    <article
      id={id}
      className={`entry-sheet${entry.isPrivate ? ' entry-private' : ''}${entry._pending ? ' entry-pending' : ''}${isHighlighted ? ' entry-media-highlight' : ''}`}
      aria-busy={entry._pending || undefined}
    >
      <div className="entry-date-column">
        <time className="entry-date" dateTime={entry.date}>
          <span>{formattedDate.weekday}</span>
          <span>{formattedDate.date}</span>
        </time>
        {entry.mood && (
          <span
            className="mood-dot"
            title={moodLabels[entry.mood] ?? entry.mood}
            style={{ background: moodColors[entry.mood] ?? '#cfd6cd' }}
            aria-hidden="true"
          />
        )}
      </div>
      <div className="entry-body">
        <div className="entry-mobile-meta">
          <time className="entry-date" dateTime={entry.date}>
            <span>{formattedDate.weekday}</span>
            <span>{formattedDate.date}</span>
          </time>
          {entry.mood && (
            <span
              className="mood-dot"
              title={moodLabels[entry.mood] ?? entry.mood}
              style={{ background: moodColors[entry.mood] ?? '#cfd6cd' }}
            />
          )}
          {entry.isPrivate && <span className="private-stamp">ЛИЧНОЕ</span>}
          {entry._pending && <span className="pending-stamp" role="status">Сохраняется…</span>}
        </div>
        {!isMediaLog && (
          <div className="entry-heading">
            <h3>{highlightText(entry.title, search)}</h3>
            <div className="entry-heading-badges">
              {entry._pending && <span className="pending-stamp" role="status">Сохраняется…</span>}
              {entry.isPrivate && <span className="private-stamp">ЛИЧНОЕ</span>}
            </div>
          </div>
        )}
        <div className="entry-stamps">
          {entry.diary && <span className="mood-stamp">{entry.diary.icon} {entry.diary.name}</span>}
          {entry.mood && <span className="mood-stamp">{moodLabels[entry.mood] ?? entry.mood}</span>}
          {entry.location && <span className="entry-location">{entry.location}</span>}
        </div>
        {isMediaLog ? (
          <section className="media-log-panel" aria-label="Медиа-отметка">
            <span className="media-log-action">{getMediaIcon(mediaItem.type)} {getMediaActionLabel(mediaItem.type)}</span>
            <MediaAttachmentCard item={mediaItem} />
            {entry.content?.trim() && <p className="media-log-comment">{entry.content}</p>}
          </section>
        ) : (
          <>
            {entry.content && <p className="entry-content">{highlightText(entry.content, search)}</p>}
            {entry.tags.length > 0 && (
              <p className="tag-list" aria-label="Теги">
                {entry.tags.map((tag, index) => <span className="tag-text" key={`${tag}-${index}`}>#{tag}</span>)}
              </p>
            )}
            <PhotoGallery photos={entry.photos} title={getEntryDisplayTitle(entry)} />
            {entry.mediaItems?.length > 0 && (
              <div className="entry-media-list" aria-label="Фильмы, книги и музыка">
                {entry.mediaItems.map((item) => <MediaAttachmentCard item={item} key={item.id ?? `${item.type}-${item.externalId}`} />)}
              </div>
            )}
          </>
        )}
        {!readOnly && (
          <div className="entry-actions">
            <button className="text-button" type="button" onClick={() => onToggleBookmark(entry.id)} disabled={entry._pending}>
              {entry.isBookmarked ? '★ В закладках' : '☆ В закладки'}
            </button>
            <button className="text-button" type="button" onClick={() => onHistory(entry.id)} disabled={entry._pending}>
              История версий
            </button>
            <button className="text-button" type="button" onClick={() => onEdit(entry.id)} disabled={entry._pending}>
              Править
            </button>
            <button className="text-button delete-button" type="button" onClick={() => onDelete(entry.id)} disabled={entry._pending}>
              Удалить
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

export default memo(EntryItem)

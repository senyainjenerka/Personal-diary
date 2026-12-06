import { useState } from 'react'

const mediaTypes = {
  movie: { icon: '🎬', label: 'Фильм' },
  book: { icon: '📚', label: 'Книга' },
  track: { icon: '🎵', label: 'Песня' },
}

function MediaAttachmentCard({ item, compact = false }) {
  const [coverFailed, setCoverFailed] = useState(false)
  const mediaType = mediaTypes[item.type] ?? { icon: '🎞️', label: 'Медиа' }

  return (
    <article className={`media-attachment${compact ? ' media-attachment-compact' : ''}`}>
      {item.coverUrl && !coverFailed ? (
        <img
          className="media-attachment-cover"
          src={item.coverUrl}
          alt={`Обложка: ${item.title}`}
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
        />
      ) : (
        <div className="media-attachment-placeholder" aria-label={`${mediaType.label}: обложка недоступна`}>
          <span>{mediaType.icon}</span>
        </div>
      )}
      <div className="media-attachment-details">
        <strong title={item.title}>{item.title}</strong>
        {item.subtitle && <span>{item.subtitle}</span>}
        <div className="media-attachment-meta">
          {item.year && <span>{item.year}</span>}
          {item.rating && <span className="media-rating" aria-label={`Оценка ${item.rating} из 5`}>
            {'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}
          </span>}
        </div>
        {item.type === 'track' && item.previewUrl && (
          <audio controls preload="none" src={item.previewUrl} aria-label={`Прослушать отрывок: ${item.title}`} />
        )}
      </div>
    </article>
  )
}

export default MediaAttachmentCard

export function getMediaIcon(type) {
  if (type === 'movie') return '🎬'
  if (type === 'book') return '📚'
  if (type === 'track') return '🎵'
  return '🎞️'
}

export function getMediaActionLabel(type) {
  if (type === 'movie') return 'Посмотрела'
  if (type === 'book') return 'Читала'
  if (type === 'track') return 'Слушала'
  return 'Отметила'
}

export function getEntryDisplayTitle(entry) {
  if (entry?.title) return entry.title
  const mediaItem = entry?.mediaItems?.[0]
  return mediaItem ? `${getMediaIcon(mediaItem.type)} ${mediaItem.title}` : 'Отметка дня'
}

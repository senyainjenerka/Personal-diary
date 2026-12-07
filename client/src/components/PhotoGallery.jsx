import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fileUrl } from '../api.js'

function PhotoGallery({ photos, title }) {
  const [activeIndex, setActiveIndex] = useState(null)

  useEffect(() => {
    if (activeIndex === null) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') setActiveIndex(null)
      if (event.key === 'ArrowRight') setActiveIndex((index) => (index + 1) % photos.length)
      if (event.key === 'ArrowLeft') setActiveIndex((index) => (index - 1 + photos.length) % photos.length)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeIndex, photos.length])

  if (!photos.length) return null

  return (
    <>
      <div className="photo-list" aria-label="Фотографии записи">
        {photos.map((photo, index) => (
          <button
            className="entry-photo-button"
            key={`${photo}-${index}`}
            type="button"
            onClick={() => setActiveIndex(index)}
            aria-label={`Открыть фото ${index + 1} к записи «${title}»`}
          >
            <img
              className="entry-photo"
              src={fileUrl(photo)}
              alt={`Фото ${index + 1} к записи «${title}»`}
              onError={(event) => {
                event.currentTarget.hidden = true
              }}
            />
          </button>
        ))}
      </div>
      {activeIndex !== null && createPortal(
        <div
          className="photo-lightbox"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActiveIndex(null)
          }}
        >
          <section className="photo-lightbox-dialog" role="dialog" aria-modal="true" aria-label={`Фото к записи «${title}»`}>
            <button className="photo-lightbox-close" type="button" onClick={() => setActiveIndex(null)} aria-label="Закрыть фото">
              ×
            </button>
            {photos.length > 1 && (
              <button
                className="photo-lightbox-nav photo-lightbox-previous"
                type="button"
                onClick={() => setActiveIndex((index) => (index - 1 + photos.length) % photos.length)}
                aria-label="Предыдущее фото"
              >
                ‹
              </button>
            )}
            <img src={fileUrl(photos[activeIndex])} alt={`Фото ${activeIndex + 1} к записи «${title}»`} />
            <span className="photo-lightbox-count">{activeIndex + 1} / {photos.length}</span>
            {photos.length > 1 && (
              <button
                className="photo-lightbox-nav photo-lightbox-next"
                type="button"
                onClick={() => setActiveIndex((index) => (index + 1) % photos.length)}
                aria-label="Следующее фото"
              >
                ›
              </button>
            )}
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}

export default PhotoGallery

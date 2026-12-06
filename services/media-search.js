const timeoutMilliseconds = 5000;

function mapItunesResult(item, type) {
  const isMovie = type === 'movie';
  return {
    externalId: String(item.trackId),
    type,
    title: item.trackName || 'Без названия',
    subtitle: isMovie ? item.primaryGenreName || item.artistName || null : item.artistName || null,
    year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : null,
    coverUrl: item.artworkUrl100
      ? item.artworkUrl100.replace(/100x100/gi, '600x600')
      : null,
    previewUrl: type === 'track' ? item.previewUrl || null : null
  };
}

function mapBookResult(item) {
  const volume = item.volumeInfo || {};
  const thumbnail = volume.imageLinks?.thumbnail || volume.imageLinks?.smallThumbnail || '';
  return {
    externalId: String(item.id),
    type: 'book',
    title: volume.title || 'Без названия',
    subtitle: volume.authors?.join(', ') || null,
    year: volume.publishedDate ? String(volume.publishedDate).slice(0, 4) : null,
    coverUrl: thumbnail ? thumbnail.replace(/^http:\/\//i, 'https://') : null,
    previewUrl: null
  };
}

function mapKinopoiskResult(item) {
  return {
    externalId: String(item.filmId),
    type: 'movie',
    title: item.nameRu || item.nameEn || 'Без названия',
    subtitle: Array.isArray(item.genres) ? item.genres.map((genre) => genre.genre).filter(Boolean).join(', ') || null : null,
    year: item.year ? String(item.year) : null,
    coverUrl: item.posterUrl || item.posterUrlPreview || null,
    previewUrl: null
  };
}

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMilliseconds);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(`Media provider returned HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Media search timed out after 5 seconds');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function searchItunes(query, type) {
  const url = new URL('https://itunes.apple.com/search');
  url.search = new URLSearchParams({
    term: query,
    entity: type === 'track' ? 'song' : 'movie',
    limit: '6',
    country: 'RU'
  });
  const data = await fetchJson(url);
  return (data.results || []).map((item) => mapItunesResult(item, type));
}

async function searchBooks(query) {
  const url = new URL('https://www.googleapis.com/books/v1/volumes');
  url.search = new URLSearchParams({
    q: query,
    maxResults: '6',
    ...(process.env.GOOGLE_BOOKS_API_KEY ? { key: process.env.GOOGLE_BOOKS_API_KEY } : {})
  });
  const data = await fetchJson(url);
  return (data.items || []).map(mapBookResult);
}

async function searchKinopoisk(query) {
  const url = new URL('https://kinopoiskapiunofficial.tech/api/v2.1/films/search-by-keyword');
  url.search = new URLSearchParams({ keyword: query });
  const data = await fetchJson(url, {
    headers: {
      'X-API-API-KEY': process.env.KINOPOISK_API_KEY,
      'X-API-KEY': process.env.KINOPOISK_API_KEY
    }
  });
  return (data.films || []).slice(0, 6).map(mapKinopoiskResult);
}

async function searchMedia(type, query) {
  if (type === 'track') return searchItunes(query, type);
  if (type === 'book') return searchBooks(query);
  if (type === 'movie') {
    return process.env.KINOPOISK_API_KEY
      ? searchKinopoisk(query)
      : searchItunes(query, type);
  }
  throw new TypeError('Media type must be movie, book, or track');
}

module.exports = {
  searchMedia,
  mapItunesResult,
  mapBookResult,
  mapKinopoiskResult
};

const { isEntryDateAllowed, getEntryDateBounds } = require('./entry-date');

function invalidInput(message) {
  const error = new Error(message);
  error.userMessage = message;
  return error;
}

function parseTelegramEntryInput(input, now = new Date()) {
  let content = String(input || '').trim();
  content = content.replace(/^\/entry(?:@\w+)?(?:\s+|$)/i, '').trim();

  let date = getEntryDateBounds(now).max;
  const dateMatch = content.match(/^(\d{4}-\d{2}-\d{2})(?:\s+|$)/);
  if (dateMatch) {
    date = dateMatch[1];
    content = content.slice(dateMatch[0].length).trim();
    if (!isEntryDateAllowed(date, now)) {
      const { min, max } = getEntryDateBounds(now);
      throw invalidInput(`Дата должна быть от ${min} до ${max}. Будущие даты недоступны.`);
    }
  }

  const tags = [];
  const seenTags = new Set();
  content = content.replace(/#([\p{L}\p{N}_-]+)/gu, (_, name) => {
    const normalized = name.toLocaleLowerCase('ru-RU');
    if (!seenTags.has(normalized)) {
      seenTags.add(normalized);
      tags.push(name);
    }
    return ' ';
  }).replace(/\s+/g, ' ').trim();

  if (tags.length > 10) {
    throw invalidInput('Можно добавить не более 10 тегов к одной записи.');
  }
  if (tags.some((tag) => tag.length > 40)) {
    throw invalidInput('Длина каждого тега не должна превышать 40 символов.');
  }

  return { date, tags, content };
}

module.exports = { parseTelegramEntryInput };

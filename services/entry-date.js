const timeZone = process.env.DIARY_TIME_ZONE || 'Europe/Moscow';
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function getEntryDateBounds(now = new Date()) {
  const dateParts = Object.fromEntries(dateFormatter.formatToParts(now).map(({ type, value }) => [type, value]));
  const maximum = new Date(Date.UTC(Number(dateParts.year), Number(dateParts.month) - 1, Number(dateParts.day)));
  const minimum = new Date(maximum);
  const day = minimum.getUTCDate();
  minimum.setUTCDate(1);
  minimum.setUTCFullYear(minimum.getUTCFullYear() - 10);
  const lastDay = new Date(Date.UTC(minimum.getUTCFullYear(), minimum.getUTCMonth() + 1, 0)).getUTCDate();
  minimum.setUTCDate(Math.min(day, lastDay));

  return { min: formatDate(minimum), max: formatDate(maximum) };
}

function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && formatDate(date) === value;
}

function isEntryDateAllowed(value, now = new Date()) {
  if (!isValidDateOnly(value)) return false;
  const { min, max } = getEntryDateBounds(now);
  return value >= min && value <= max;
}

module.exports = { getEntryDateBounds, isValidDateOnly, isEntryDateAllowed };

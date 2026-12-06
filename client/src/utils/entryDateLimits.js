function formatLocalDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getEntryDateLimits(now = new Date()) {
  const maxDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const minDate = new Date(maxDate.getFullYear() - 10, maxDate.getMonth(), 1)
  const lastDay = new Date(minDate.getFullYear(), minDate.getMonth() + 1, 0).getDate()
  minDate.setDate(Math.min(maxDate.getDate(), lastDay))
  return { min: formatLocalDate(minDate), max: formatLocalDate(maxDate) }
}

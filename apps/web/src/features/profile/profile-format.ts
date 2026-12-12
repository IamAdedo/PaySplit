const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const dottedDate = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const parseDate = (value?: string) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "2024-01-15T…" → "January 2024" */
export const formatMonthYear = (value?: string) => {
  const date = parseDate(value);
  return date ? monthYear.format(date) : undefined;
};

/** "2024-04-24T…" → "24.04.2024" */
export const formatDottedDate = (value?: string) => {
  const date = parseDate(value);
  return date ? dottedDate.format(date).replace(/\//g, '.') : undefined;
};

/** Id of PrefixedField's error/hint line: pass it as the input's aria-describedby. */
export const fieldMessageId = (inputId: string) => `${inputId}-message`;

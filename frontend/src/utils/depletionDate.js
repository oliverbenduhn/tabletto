const millisecondsPerDay = 86_400_000;

const dateFormat = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
});

function isoDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

function dayNumber(value) {
  const date = isoDay(value);
  return date ? Date.parse(`${date}T00:00:00Z`) / millisecondsPerDay : NaN;
}

export function depletionDay(value) {
  return isoDay(value);
}

export function formatDepletionDate(value) {
  const day = dayNumber(value);
  return Number.isFinite(day) ? dateFormat.format(day * millisecondsPerDay) : 'Keine Leerstandsprognose';
}

export function projectionOrigin(medications) {
  // The API encodes the projected calendar day at UTC noon and floors the
  // same reach used in the response. Recover its reference day independently
  // of the browser's timezone and daylight-saving transitions.
  for (const medication of medications) {
    const day = dayNumber(medication.depletion_date);
    if (Number.isFinite(day) && Number.isFinite(medication.days_remaining)) {
      return day - Math.floor(medication.days_remaining);
    }
  }
  return null;
}

export function depletionOffset(value, origin) {
  return origin === null ? NaN : dayNumber(value) - origin;
}

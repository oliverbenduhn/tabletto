import MedicationStatus, { STATUS_LABELS } from '../Medications/MedicationStatus';

export default function StatusDistribution({ counts, medications }) {
  if (!counts.total) return null;
  const ranges = medications.map(med => med.days_remaining).filter(Number.isFinite);
  const average = ranges.length ? Math.round(ranges.reduce((sum, days) => sum + days, 0) / ranges.length) : null;

  return (
    <section className="stock-summary" aria-label="Statusverteilung">
      <span>{counts.total} Medikamente</span>
      <span className="stock-summary-bar" aria-hidden="true">
        {Object.keys(STATUS_LABELS).filter(status => counts[status]).map(status => (
          <i key={status} data-status={status} style={{ flexGrow: counts[status] }} />
        ))}
      </span>
      {Object.keys(STATUS_LABELS).map(status => <span key={status}><MedicationStatus status={status} /> {counts[status]}</span>)}
      <span>Ø Reichweite <strong>{average === null ? '–' : `${average} Tage`}</strong></span>
    </section>
  );
}

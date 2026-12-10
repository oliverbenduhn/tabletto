export const STATUS_LABELS = {
  good: 'Stabil',
  warning: 'Warnung',
  critical: 'Kritisch'
};

export default function MedicationStatus({ status }) {
  return <span className="stock-status" data-status={status}>{STATUS_LABELS[status] || 'Unbekannt'}</span>;
}

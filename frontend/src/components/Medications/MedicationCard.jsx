import { Link } from 'react-router-dom';
import { formatDepletionDate } from '../../utils/depletionDate';
import MedicationStatus from './MedicationStatus';

const rangeFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

export function formatReach(medication) {
  const days = medication.days_remaining;
  if (!Number.isFinite(days)) return 'Unbegrenzt';
  return days < 0 ? `${rangeFormat.format(-days)} Tage überfällig` : `${rangeFormat.format(days)} Tage`;
}

export function MedicationName({ medication, onOpen, selected, linkState }) {
  const interval = medication.interval_days > 1
    ? `Alle ${medication.interval_days} Tage`
    : 'Täglich';
  return (
    <div className="stock-medication-name">
      <h3>
        <Link to={`/medication/${medication.id}`} state={linkState} onClick={event => onOpen(event, medication.id)}
          aria-current={selected ? 'true' : undefined}>
          {medication.name}
        </Link>
      </h3>
      <span>{interval}</span>
    </div>
  );
}

export default function MedicationCard({ medication, selected, onOpen, linkState }) {
  return (
    <article className="stock-card" data-selected={selected}>
      <MedicationName medication={medication} onOpen={onOpen} selected={selected} linkState={linkState} />
      <MedicationStatus status={medication.warning_status} />
      <dl>
        <div><dt>Bestand</dt><dd>{medication.current_stock}</dd></div>
        <div><dt>Reichweite</dt><dd>{formatReach(medication)}</dd></div>
        <div><dt>Leerstandsdatum</dt><dd>{formatDepletionDate(medication.depletion_date)}</dd></div>
      </dl>
    </article>
  );
}

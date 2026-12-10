import MedicationCard, { MedicationName, formatReach } from './MedicationCard';
import MedicationStatus from './MedicationStatus';
import { depletionOffset, formatDepletionDate } from '../../utils/depletionDate';

function TimelineCell({ medication, origin, horizon }) {
  const offset = depletionOffset(medication.depletion_date, origin);
  const date = formatDepletionDate(medication.depletion_date);
  const isPlaced = Number.isFinite(offset) && offset >= 0 && offset <= horizon;
  return (
    <div className="stock-timeline-cell">
      <span className="stock-timeline-date">{date}</span>
      {isPlaced && <span className="stock-timeline-marker" aria-hidden="true"
        data-status={medication.warning_status} data-align={offset / horizon >= 0.65 ? 'end' : 'start'}
        style={{ '--marker-position': `${offset / horizon * 100}%` }}>
        <span>{formatReach(medication)}</span>
      </span>}
      {!isPlaced && offset <= horizon && <span className="stock-timeline-caption">{date}</span>}
      {!medication.depletion_date && <span className="stock-timeline-caption">Keine Leerstandsprognose</span>}
    </div>
  );
}

export default function MedicationList({ medications, viewMode, onOpen, selected, horizon, origin, linkState }) {
  if (viewMode === 'grid') {
    return <div className="stock-cards">
      {medications.map(medication => <MedicationCard key={medication.id} medication={medication}
        selected={selected === medication.id} onOpen={onOpen} linkState={linkState} />)}
    </div>;
  }

  return (
    <div className="stock-timeline" style={{ '--axis-step': `${100 / (horizon / 7)}%` }}>
      <div className="stock-timeline-head" aria-hidden="true">
        <span>Medikament</span><span>Bestand</span><span>Status</span>
        <div>
          <span>Voraussichtlicher Leerstand</span>
          <div className="stock-axis">
            {Array.from({ length: horizon / 7 + 1 }, (_, index) => (
              <span key={index} style={{ left: `${index * 7 / horizon * 100}%` }}>{index === 0 ? 'Heute' : index * 7}</span>
            ))}
          </div>
        </div>
        <span className="stock-later">Später</span>
      </div>
      <ul className="stock-timeline-rows" aria-label="Medikamente auf der Leerstandsachse">
        {medications.map(medication => {
          const later = depletionOffset(medication.depletion_date, origin) > horizon;
          return (
            <li key={medication.id} className="stock-timeline-row" data-selected={selected === medication.id}>
              <MedicationName medication={medication} selected={selected === medication.id}
                onOpen={onOpen} linkState={linkState} />
              <span className="stock-quantity"><span className="sr-only">Bestand </span>{medication.current_stock}</span>
              <MedicationStatus status={medication.warning_status} />
              <TimelineCell medication={medication} origin={origin} horizon={horizon} />
              <span className="stock-later" aria-hidden="true">{later ? formatDepletionDate(medication.depletion_date) : '–'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

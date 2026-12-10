import { useId, useRef } from 'react';
import { formatDateTime } from '../../utils/dateFormatter';
import { formatDepletionDate } from '../../utils/depletionDate';
import Button from '../Common/Button';
import MedicationStatus from './MedicationStatus';
import { formatReach } from './MedicationCard';

function MedicationDetail({ medication, onAddPackage, onSetStock, onPhotoUpload, onPhotoDelete,
  photoUploading, children }) {
  const photoInput = useRef(null);
  const notesHeading = useId();
  if (!medication) return children;

  const interval = medication.interval_days > 1;
  const lastMeasured = formatDateTime(medication.last_stock_measured_at);
  const entries = interval ? [
    ['Einnahme-Intervall', `Alle ${medication.interval_days} Tage`],
    ['Dosierung pro Einnahme', medication.dosage_per_interval],
    ['Nächste Einnahme', medication.next_due_at ? formatDepletionDate(medication.next_due_at) : '–'],
    ['Verbleibende Einnahmen', Number.isFinite(medication.intervals_remaining) ? medication.intervals_remaining.toFixed(1) : '–']
  ] : [
    ['Dosierung morgens', medication.dosage_morning],
    ['Dosierung mittags', medication.dosage_noon],
    ['Dosierung abends', medication.dosage_evening],
    ['Tagesverbrauch', medication.daily_consumption]
  ];

  return (
    <div className="medication-detail">
      <section className="medication-stock">
        <h1>{medication.name}</h1>
        <div className="medication-stock-facts">
          <div className="medication-stock-number">
            <span>Aktueller Bestand:</span> <b>{medication.current_stock}</b>
          </div>
          <div><span>Reichweite</span><strong>{formatReach(medication)}</strong></div>
          <div><span>Leerstandsdatum</span><strong>{formatDepletionDate(medication.depletion_date)}</strong></div>
          <MedicationStatus status={medication.warning_status} />
        </div>
        {medication.current_stock === 0 && <p className="workplace-alert"><strong>Aufgebraucht.</strong> Letzte Messung: {lastMeasured}</p>}
        <div className="detail-navigation">
          <div className="medication-admin">
            <Button onClick={onAddPackage}>Packung hinzufügen</Button>
            <Button variant="secondary" onClick={onSetStock}>Bestand setzen</Button>
          </div>
        </div>
      </section>
      {children}
      <aside className="medication-metadata" aria-label="Medikamentendaten">
        <h2>Medikamentendaten</h2>
        <dl>
          {[...entries,
            ['Einheiten pro Packung', medication.tablets_per_package],
            ['Warngrenze (Tage)', medication.warning_threshold_days],
            ['Letzter Bestand gemessen', lastMeasured]
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '–'}</dd></div>)}
        </dl>
        {medication.notes?.trim() && (
          <section aria-labelledby={notesHeading} className="detail-notes">
            <h3 id={notesHeading}>Notizen</h3>
            <p>{medication.notes}</p>
          </section>
        )}
        <section className="detail-photo">
          <h3>Packungsfoto</h3>
          {medication.photo_url
            ? <img src={medication.photo_url} alt={`Foto von ${medication.name}`} />
            : <p>Noch kein Foto hinterlegt.</p>}
          <div className="medication-admin">
            <Button variant="secondary" onClick={() => photoInput.current?.click()} disabled={photoUploading}>
              {photoUploading ? 'Datei wird geladen …' : 'Foto hochladen'}
            </Button>
            <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/gif,image/webp"
              aria-label="Packungsfoto auswählen" onChange={onPhotoUpload} disabled={photoUploading} hidden />
            {medication.photo_url && <Button variant="ghost" onClick={onPhotoDelete} disabled={photoUploading}>Foto löschen</Button>}
          </div>
        </section>
      </aside>
    </div>
  );
}

export default MedicationDetail;

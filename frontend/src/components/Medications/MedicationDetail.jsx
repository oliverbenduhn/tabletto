import { useRef } from 'react';
import { formatDateTime } from '../../utils/dateFormatter';
import Button from '../Common/Button';

function MedicationDetail({ medication, onAddPackage, onSetStock, onPhotoUpload, onPhotoDelete, photoUploading }) {
  const photoInput = useRef(null);
  if (!medication) {
    return null;
  }

  const daysRemaining = Number.isFinite(medication.days_remaining) ? medication.days_remaining : null;
  const isOverdue = daysRemaining !== null && daysRemaining < 0;
  const isOutOfStock = medication.current_stock === 0;

  // Format last measured timestamp
  const lastMeasuredDate = formatDateTime(medication.last_stock_measured_at);

  // Format interval display
  const intervalDisplay = medication.interval_days === 1
    ? 'Täglich'
    : medication.interval_days === 7
    ? 'Wöchentlich'
    : medication.interval_days === 14
    ? 'Alle 2 Wochen'
    : medication.interval_days === 30
    ? 'Alle 30 Tage'
    : medication.interval_days === 90
    ? 'Alle 90 Tage'
    : `Alle ${medication.interval_days} Tage`;

  // Format next due date
  const nextDueDate = medication.next_due_at
    ? new Date(medication.next_due_at).toLocaleDateString('de-DE', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    : '–';

  const info = [
    { label: 'Dosierung morgens', value: medication.dosage_morning },
    { label: 'Dosierung mittags', value: medication.dosage_noon },
    { label: 'Dosierung abends', value: medication.dosage_evening },
    { label: 'Einnahme-Intervall', value: intervalDisplay },
    { label: 'Dosierung pro Einnahme', value: medication.dosage_per_interval },
    { label: 'Nächste Einnahme', value: nextDueDate },
    { label: 'Warngrenze (Tage)', value: medication.warning_threshold_days },
    { label: 'Letzter Bestand gemessen', value: lastMeasuredDate }
  ];

  return (
    <div className="rounded-3xl border border-gray-100 bg-white/90 p-6 shadow-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-400">Medikament</p>
          <h1 className="text-2xl font-semibold text-gray-900 sm:text-3xl">{medication.name}</h1>
          <p className="text-sm text-gray-500">
            Aktueller Bestand:{' '}
            <span className={`font-semibold ${isOutOfStock ? 'text-rose-600' : 'text-gray-900'}`}>
              {medication.current_stock}
            </span>
          </p>
          {isOutOfStock && (
            <div className="mt-2 rounded-lg bg-rose-50 border border-rose-200 p-3">
              <p className="text-sm font-semibold text-rose-800">⚠️ Aufgebraucht!</p>
              <p className="text-xs text-rose-600 mt-1">
                Letzte Messung: {lastMeasuredDate}
              </p>
              {medication.daily_consumption > 0 && (
                <p className="text-xs text-rose-600">
                  Basierend auf deiner Dosierung ({medication.daily_consumption} Tabletten/Tag) wurden bereits weitere Tabletten benötigt.
                </p>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button onClick={onAddPackage} className="w-full sm:w-auto">Packung hinzufügen</Button>
          <Button variant="secondary" onClick={onSetStock} className="w-full sm:w-auto">
            Bestand setzen
          </Button>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-dashed border-blue-100 bg-blue-50/40 p-4 sm:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-400">Foto</p>
              <p className="text-sm text-gray-600">
                {medication.photo_url ? 'Aktuelles Foto der Packung.' : 'Noch kein Foto hinterlegt.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <Button variant="secondary" onClick={() => photoInput.current?.click()} disabled={photoUploading}>
                {photoUploading ? 'Lade hoch ...' : 'Foto hochladen'}
              </Button>
              <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/gif,image/webp"
                aria-label="Packungsfoto auswählen" onChange={onPhotoUpload} disabled={photoUploading} className="hidden" />
              {medication.photo_url && (
                <button
                  type="button"
                  onClick={onPhotoDelete}
                  className="min-h-11 rounded-full border border-rose-100 px-3 py-2 text-rose-600 transition hover:bg-rose-50"
                >
                  Foto löschen
                </button>
              )}
            </div>
          </div>
          {medication.photo_url && (
            <div className="mt-4 flex max-h-80 w-full items-center justify-center overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-blue-100">
              <img
                src={medication.photo_url}
                alt={`Foto von ${medication.name}`}
                className="max-h-80 w-auto max-w-full object-contain"
              />
            </div>
          )}
        </div>
        {medication.notes?.trim() && (
          <section aria-labelledby="medication-notes-heading" className="min-w-0 rounded-2xl bg-slate-50 p-4 sm:col-span-2">
            <h2 id="medication-notes-heading" className="text-sm font-semibold text-gray-900">Notizen</h2>
            <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm text-gray-700">{medication.notes}</p>
          </section>
        )}
        {info.map(field => (
          <div key={field.label} className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-gray-400">{field.label}</p>
            <p className="text-base font-semibold text-gray-900 sm:text-lg">{field.value ?? '–'}</p>
          </div>
        ))}
        <div className={`rounded-2xl p-4 sm:col-span-2 ${isOverdue ? 'bg-rose-50' : 'bg-blue-50'}`}>
          <p className={`text-xs uppercase tracking-wide ${isOverdue ? 'text-rose-400' : 'text-blue-400'}`}>
            {isOverdue ? 'Überfällig' : 'Verbleibende Tage'}
          </p>
          <p className={`text-2xl font-semibold sm:text-3xl ${isOverdue ? 'text-rose-700' : 'text-blue-700'}`}>
            {isOverdue
              ? `${Math.abs(daysRemaining).toFixed(1)} Tage`
              : daysRemaining !== null
                ? daysRemaining.toFixed(1)
                : 'Unbegrenzt'}
          </p>
          {medication.interval_days > 1 && medication.intervals_remaining !== undefined && (
            <p className="mt-2 text-xs text-gray-600">
              = {medication.intervals_remaining.toFixed(1)} Einnahmen bei {intervalDisplay}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default MedicationDetail;

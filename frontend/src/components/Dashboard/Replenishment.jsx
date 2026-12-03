import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCurrentUser } from '../../services/auth';
import api from '../../services/api';
import Button from '../Common/Button';
import Modal from '../Common/Modal';

const stageLabels = {
  planned: 'Rezept besorgen',
  prescription_received: 'Rezept erhalten',
  ordered: 'Bei der Apotheke bestellt'
};
const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const byDepletion = (a, b) => (a.depletion_date || '9999').localeCompare(b.depletion_date || '9999') || a.name.localeCompare(b.name, 'de');

function Checkbox({ children, className = '', ...props }) {
  return (
    <label className={`relative inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-2 text-sm ${className}`}>
      <input type="checkbox" className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" {...props} />
      <span aria-hidden="true"
        className="grid size-5 shrink-0 place-items-center rounded border border-slate-400 bg-white text-transparent peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50">
        ✓
      </span>
      {children}
    </label>
  );
}

function Replenishment({ medications, onChange, onModalChange }) {
  const titleId = useId();
  const bookingKey = `tabletto:stock:${getCurrentUser()?.id}:replenishment`;
  const [pending, setPending] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(bookingKey)); } catch { return null; }
  });
  const [selected, setSelected] = useState([]);
  const [showHidden, setShowHidden] = useState(false);
  const [manualId, setManualId] = useState('');
  const [booking, setBooking] = useState(null);
  const [amount, setAmount] = useState('');
  const [keepOpen, setKeepOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const open = medications.filter(med => med.replenishment_stage).sort(byDepletion);
  const suggested = medications.filter(med => !med.replenishment_stage && med.warning_status !== 'good').sort(byDepletion);
  const visible = suggested.filter(med => !med.replenishment_suggestion_hidden);
  const hidden = suggested.filter(med => med.replenishment_suggestion_hidden);
  const additional = medications.filter(med => !med.replenishment_stage && !visible.includes(med));
  const eligible = [...open.filter(med => med.replenishment_stage === 'planned'), ...visible];
  const selection = eligible.filter(med => selected.includes(med.id));
  const manual = additional.find(med => med.id === Number(manualId));

  async function run(operation) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await operation();
    } catch (err) {
      setError(err.message);
      if (err.status === 404 || err.status === 409) await onChange();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function apply(action, items) {
    return run(async () => {
      await api.updateReplenishment(action, items.map(med => ({ id: med.id, revision: med.replenishment_revision })));
      setSelected(ids => ids.filter(id => !items.some(med => med.id === id)));
      await onChange();
    });
  }

  function showBooking(med, retry = null) {
    setError('');
    onModalChange(true);
    setBooking(med);
    setAmount(String(retry?.amount ?? med.tablets_per_package));
    setKeepOpen(retry?.replenishment.keepOpen ?? false);
  }

  function closeBooking() {
    onModalChange(false);
    setBooking(null);
    setError('');
  }

  function book(event) {
    event.preventDefault();
    void run(async () => {
      let operation = pending;
      if (!operation) {
        const packageSize = Number(amount);
        if (!Number.isFinite(packageSize) || packageSize <= 0) throw new Error('Packungsgröße muss größer als 0 sein.');
        operation = {
          id: booking.id,
          amount: packageSize,
          key: crypto.getRandomValues(new Uint32Array(4)).join('-'),
          replenishment: { revision: booking.replenishment_revision, keepOpen }
        };
        try {
          sessionStorage.setItem(bookingKey, JSON.stringify(operation));
        } catch {
          throw new Error('Vorgang konnte im Browser nicht gespeichert werden. Es wurde nichts gesendet.');
        }
        setPending(operation);
      }
      try {
        await api.updateStock(operation.id, 'add_package', operation.amount, operation.key, operation.replenishment);
      } catch (err) {
        if ([400, 404, 409].includes(err.status)) {
          sessionStorage.removeItem(bookingKey);
          setPending(null);
          if (err.status !== 400) {
            closeBooking();
          }
        }
        throw err;
      }
      sessionStorage.removeItem(bookingKey);
      setPending(null);
      closeBooking();
      setFeedback('Packung wurde hinzugefügt.');
      await onChange();
    });
  }

  const actionButton = (label, action, med) => (
    <Button type="button" variant="secondary" disabled={busy} onClick={() => apply(action, [med])}>{label}</Button>
  );

  function row(med, group) {
    const stage = med.replenishment_stage;
    const selectable = group === 'suggested' || stage === 'planned';
    return (
      <li key={med.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <Link to={`/medication/${med.id}`} className="inline-flex min-h-11 items-center break-words [overflow-wrap:anywhere] font-semibold text-blue-700 underline-offset-2 hover:underline">{med.name}</Link>
          <span className="text-sm text-slate-700">Reichweite {med.days_remaining == null ? 'unbegrenzt' : `${number.format(med.days_remaining)} Tage`}</span>
        </div>
        {stage && <p className="text-sm font-medium text-slate-700">{stageLabels[stage]}</p>}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {selectable && (
            <Checkbox
              className="justify-center"
              aria-label={`${med.name} auswählen`}
              checked={selected.includes(med.id)}
              disabled={busy}
              onChange={event => {
                const checked = event.target.checked;
                setSelected(ids => checked ? [...ids, med.id] : ids.filter(id => id !== med.id));
              }}
            />
          )}
          {group === 'suggested' && actionButton('Nachschub einplanen', 'plan', med)}
          {group === 'suggested' && actionButton('Vorschlag ausblenden', 'hide', med)}
          {group === 'hidden' && actionButton('Vorschlag wieder anzeigen', 'restore', med)}
          {stage === 'prescription_received' && actionButton('Bei der Apotheke bestellt', 'order', med)}
          {stage === 'prescription_received' && actionButton('Rezepterhalt zurücknehmen', 'undo_prescription', med)}
          {stage === 'ordered' && actionButton('Bestellung zurücksetzen', 'undo_order', med)}
          {['prescription_received', 'ordered'].includes(stage) &&
            <Button type="button" disabled={busy || Boolean(pending)} onClick={() => showBooking(med)}>Packung hinzufügen</Button>}
          {stage && actionButton('Besorgung beenden', 'finish', med)}
        </div>
      </li>
    );
  }

  if (!medications.length && !pending) return null;
  const pendingMed = pending && medications.find(med => med.id === pending.id);
  return (
    <section aria-labelledby={titleId} className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm sm:p-5">
      <h2 id={titleId} className="text-xl font-semibold text-gray-900">Nachschub</h2>
      {feedback && <p role="status" className="text-sm text-emerald-700">{feedback}</p>}
      {error && !booking && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {pending && !booking && (
        <Button type="button" disabled={busy} onClick={() => showBooking(pendingMed || { id: pending.id }, pending)}>
          Packungsbuchung erneut versuchen
        </Button>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 font-semibold">Offene Besorgungen</h3>
          {open.length ? <ul className="space-y-2">{open.map(med => row(med, 'open'))}</ul> : <p className="text-sm text-slate-600">Keine offenen Besorgungen.</p>}
        </div>
        <div>
          <h3 className="mb-2 font-semibold">Neue Vorschläge</h3>
          {visible.length ? <ul className="space-y-2">{visible.map(med => row(med, 'suggested'))}</ul> : <p className="text-sm text-slate-600">Keine neuen Vorschläge.</p>}
          {hidden.length > 0 && (
            <>
              <Button type="button" variant="ghost" aria-expanded={showHidden} onClick={() => setShowHidden(!showHidden)}>
                {showHidden ? 'Ausgeblendete Vorschläge schließen' : 'Ausgeblendete Vorschläge anzeigen'}
              </Button>
              {showHidden && <ul aria-label="Ausgeblendete Vorschläge" className="space-y-2">{hidden.map(med => row(med, 'hidden'))}</ul>}
            </>
          )}
        </div>
      </div>
      {eligible.length > 0 && (
        <Button type="button" disabled={busy || !selection.length} onClick={() => apply('receive_prescription', selection)}>
          Rezept erhalten{selection.length > 0 ? ` (${selection.length})` : ''}
        </Button>
      )}
      {additional.length > 0 && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          if (manual) void apply('plan', [manual]);
        }}>
          <label className="grid min-w-0 max-w-full gap-1 text-sm font-medium text-slate-700">
            Weiteres Medikament einplanen
            <select className="min-h-11 min-w-0 max-w-full rounded-lg border border-slate-300 px-2"
              value={manual ? manualId : ''} onChange={event => setManualId(event.target.value)} disabled={busy}>
              <option value="">Medikament auswählen</option>
              {additional.map(med => <option value={med.id} key={med.id}>{med.name}</option>)}
            </select>
          </label>
          <Button type="submit" variant="secondary" disabled={busy || !manual}>Nachschub einplanen</Button>
        </form>
      )}
      {booking && (
        <Modal isOpen title="Packung hinzufügen" onClose={() => { if (!busy) closeBooking(); }}>
          <form onSubmit={book} className="space-y-3">
            <label className="grid gap-1 text-sm font-medium">
              Packungsgröße (Tabletten)
              <input className="min-h-11 rounded-lg border border-slate-300 px-2" type="number" step="any"
                required value={amount} onChange={event => setAmount(event.target.value)} disabled={busy || Boolean(pending)} />
            </label>
            <Checkbox checked={keepOpen} onChange={event => setKeepOpen(event.target.checked)}
              disabled={busy || Boolean(pending)}>
              Weitere Packungen stehen aus
            </Checkbox>
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            <Button type="submit" disabled={busy}>{pending ? 'Erneut versuchen' : 'Bestätigen'}</Button>
          </form>
        </Modal>
      )}
    </section>
  );
}

export default Replenishment;

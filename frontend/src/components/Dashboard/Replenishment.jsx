import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCurrentUser } from '../../services/auth';
import { clearStockBooking, newStockOperationKey, readStockBooking, saveStockBooking, stockBookingKey } from '../../utils/pendingStockBooking';
import Button from '../Common/Button';
import Modal from '../Common/Modal';
import Menu from '../Common/Menu';
import MedicationStatus from '../Medications/MedicationStatus';
import { formatDepletionDate } from '../../utils/depletionDate';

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

function Replenishment({ medications, onAction, onBook, onRefresh, onModalChange,
  detailLinkState, onOpenDetail, initialView, onViewChange }) {
  const bookingKey = stockBookingKey(getCurrentUser()?.id, 'replenishment');
  const [pending, setPending] = useState(() => readStockBooking(bookingKey));
  const [selected, setSelected] = useState(initialView?.selected ?? []);
  const [showHidden, setShowHidden] = useState(initialView?.showHidden ?? false);
  const [showAdditional, setShowAdditional] = useState(initialView?.showAdditional ?? false);
  const [booking, setBooking] = useState(null);
  const [amount, setAmount] = useState('');
  const [keepOpen, setKeepOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [feedbackMedication, setFeedbackMedication] = useState(null);

  useEffect(() => {
    onViewChange?.({ showHidden, showAdditional, selected });
  }, [showHidden, showAdditional, selected]);

  const open = medications.filter(med => med.replenishment_stage).sort(byDepletion);
  const suggested = medications.filter(med => !med.replenishment_stage && med.warning_status !== 'good').sort(byDepletion);
  const visible = suggested.filter(med => !med.replenishment_suggestion_hidden);
  const hidden = suggested.filter(med => med.replenishment_suggestion_hidden);
  const additional = medications.filter(med => !med.replenishment_stage && med.warning_status === 'good')
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const eligible = [
    ...open.filter(med => med.replenishment_stage === 'planned'),
    ...visible,
    ...(showHidden ? hidden : []),
    ...(showAdditional ? additional : [])
  ];
  const selection = eligible.filter(med => selected.includes(med.id));

  async function run(operation) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setFeedback('');
    setFeedbackMedication(null);
    try {
      await operation();
    } catch (err) {
      setError(err.message);
      if (err.status === 404 || err.status === 409) await onRefresh();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function apply(action, items) {
    return run(async () => {
      await onAction(action, items);
      setSelected(ids => ids.filter(id => !items.some(med => med.id === id)));
      if (action === 'receive_prescription') {
        setFeedback(items.length === 1 ? 'Rezepterhalt erfasst.' : `Rezepterhalt für ${items.length} Medikamente erfasst.`);
      }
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
          key: newStockOperationKey(),
          replenishment: { revision: booking.replenishment_revision, keepOpen }
        };
        try {
          saveStockBooking(bookingKey, operation);
        } catch {
          throw new Error('Vorgang konnte im Browser nicht gespeichert werden. Es wurde nichts gesendet.');
        }
        setPending(operation);
      }
      try {
        await onBook(operation);
      } catch (err) {
        if ([400, 404, 409].includes(err.status)) {
          clearStockBooking(bookingKey);
          setPending(null);
          if (err.status !== 400) {
            closeBooking();
          }
          throw err;
        }
        throw new Error('Buchungsstatus unklar. Wiederhole dieselbe Packungsbuchung.');
      }
      clearStockBooking(bookingKey);
      setPending(null);
      closeBooking();
      setFeedbackMedication(operation.id);
      setFeedback('Packung wurde hinzugefügt.');
    });
  }

  const actionButton = (label, action, med) => (
    <Button type="button" variant="secondary" disabled={busy} onClick={() => apply(action, [med])}>{label}</Button>
  );

  function row(med, group) {
    const stage = med.replenishment_stage;
    const selectable = !stage || stage === 'planned';
    return (
      <li key={med.id} className="supply-entry">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <Link to={`/medication/${med.id}`} state={detailLinkState} onClick={onOpenDetail} className="workplace-link">{med.name}</Link>
          <MedicationStatus status={med.warning_status} />
          <span className="supply-reach">Reichweite {med.days_remaining == null ? 'unbegrenzt' : `${number.format(med.days_remaining)} Tage`}</span>
        </div>
        <p className="supply-date">{formatDepletionDate(med.depletion_date)}</p>
        {feedback && feedbackMedication === med.id && stage && <p role="status" className="workplace-feedback">{feedback}</p>}
        {pending?.id === med.id && !booking && <Button type="button" disabled={busy} onClick={() => showBooking(med, pending)}>
          Packungsbuchung erneut versuchen
        </Button>}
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
          {!stage && actionButton('Nachschub einplanen', 'plan', med)}
          {group === 'suggested' && actionButton('Vorschlag ausblenden', 'hide', med)}
          {group === 'hidden' && actionButton('Vorschlag wieder anzeigen', 'restore', med)}
          {stage === 'prescription_received' && actionButton('Bei der Apotheke bestellt', 'order', med)}
          {['prescription_received', 'ordered'].includes(stage) &&
            <Button type="button" disabled={busy || Boolean(pending)} onClick={() => showBooking(med)}>Packung hinzufügen</Button>}
          {stage && <Menu trigger={<button type="button" className="workplace-button" disabled={busy} aria-haspopup="menu">Weitere Aktionen</button>}>
            {stage === 'prescription_received' && <Menu.Item label="Rezepterhalt zurücknehmen" onClick={() => apply('undo_prescription', [med])} />}
            {stage === 'ordered' && <Menu.Item label="Bestellung zurücksetzen" onClick={() => apply('undo_order', [med])} />}
            <Menu.Item label="Besorgung beenden" onClick={() => apply('finish', [med])} />
          </Menu>}
        </div>
      </li>
    );
  }

  const pendingMed = pending && medications.find(med => med.id === pending.id);
  const feedbackMed = medications.find(med => med.id === feedbackMedication);
  const pendingInList = pendingMed && (open.includes(pendingMed) || visible.includes(pendingMed)
    || (showHidden && hidden.includes(pendingMed)) || (showAdditional && additional.includes(pendingMed)));
  return (
    <section aria-label="Nachschub" className="supply-board">
      {feedback && !feedbackMed?.replenishment_stage && <p role="status" className="workplace-feedback">
        {feedbackMed && <strong>{feedbackMed.name} · </strong>}<span>{feedback}</span>
      </p>}
      {error && !booking && <p role="alert" className="workplace-alert">{error}</p>}
      {pending && !booking && !pendingInList && (
        <div className="workplace-alert">
          {pendingMed && <p>{pendingMed.name} · Buchungsstatus unklar</p>}
          <Button type="button" disabled={busy} onClick={() => showBooking(pendingMed || { id: pending.id }, pending)}>
            Packungsbuchung erneut versuchen
          </Button>
        </div>
      )}
      {selection.length > 0 && (
        <div className="supply-selection">
          <span>{selection.length} ausgewählt</span>
          <Button type="button" disabled={busy} onClick={() => apply('receive_prescription', selection)}>
            Rezept erhalten ({selection.length})
          </Button>
        </div>
      )}
      <h2>Offene Besorgungen</h2>
      <div className="supply-stages">
        {Object.entries(stageLabels).map(([stage, label]) => {
          const items = open.filter(med => med.replenishment_stage === stage);
          return <section className="supply-column" key={stage}>
            <h3>{label} <span>{items.length}</span></h3>
            {items.length > 0 ? <ul>{items.map(med => row(med, 'open'))}</ul> : <p className="workplace-empty">Keine offenen Einträge.</p>}
          </section>;
        })}
      </div>
      <section className="supply-proposals">
        <h2>Vorschläge</h2>
        <h3>Neue Vorschläge</h3>
        {visible.length ? <ul>{visible.map(med => row(med, 'suggested'))}</ul> : <p className="workplace-empty">Keine neuen Vorschläge.</p>}
        {hidden.length > 0 && (
          <>
            <Button type="button" variant="ghost" aria-expanded={showHidden} onClick={() => {
              if (showHidden) setSelected(ids => ids.filter(id => !hidden.some(med => med.id === id)));
              setShowHidden(!showHidden);
            }}>
              {showHidden ? 'Ausgeblendete Vorschläge schließen' : 'Ausgeblendete Vorschläge anzeigen'}
            </Button>
            {showHidden && <ul aria-label="Ausgeblendete Vorschläge">{hidden.map(med => row(med, 'hidden'))}</ul>}
          </>
        )}
        {additional.length > 0 && (
          <>
            <Button type="button" variant="ghost" aria-expanded={showAdditional} onClick={() => {
              if (showAdditional) setSelected(ids => ids.filter(id => !additional.some(med => med.id === id)));
              setShowAdditional(!showAdditional);
            }}>
              {showAdditional ? 'Weitere Medikamente ausblenden' : 'Weitere Medikamente anzeigen'}
            </Button>
            {showAdditional && <ul aria-label="Weitere Medikamente">{additional.map(med => row(med, 'additional'))}</ul>}
          </>
        )}
      </section>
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

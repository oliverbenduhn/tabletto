import { useEffect, useState, useRef } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import MedicationDetail from '../components/Medications/MedicationDetail';
import MedicationForm from '../components/Medications/MedicationForm';
import { formatReach } from '../components/Medications/MedicationCard';
import Modal from '../components/Common/Modal';
import Menu from '../components/Common/Menu';
import Button from '../components/Common/Button';
import { formatDateTime } from '../utils/dateFormatter';
import api from '../services/api';
import { clearStockBooking, newStockOperationKey, readStockBooking, saveStockBooking, stockBookingKey } from '../utils/pendingStockBooking';
import { getCurrentUser } from '../services/auth';
import useLiveRefresh from '../hooks/useLiveRefresh';
import DataFreshness from '../components/Common/DataFreshness';
import MedicationStatus from '../components/Medications/MedicationStatus';
import { formatDepletionDate } from '../utils/depletionDate';

const HISTORY_LABELS = {
  add_package: 'Packung hinzugefügt',
  set_stock: 'Bestand gesetzt',
  manual_correction: 'Bestand korrigiert',
  auto_deduction_morning: 'Automatischer Abzug morgens',
  auto_deduction_noon: 'Automatischer Abzug mittags',
  auto_deduction_evening: 'Automatischer Abzug abends',
  auto_deduction_interval: 'Automatischer Intervall-Abzug'
};

const UNCLEAR_STOCK = 'Buchungsstatus unklar. Wiederhole dieselbe Buchung, um den Status zu klären.';

function MedicationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const viewState = useOutletContext();
  const origin = location.state?.medicationOrigin;
  const canReturn = origin && viewState.current[origin];

  useEffect(() => { window.scrollTo(0, 0); }, [id]);

  return <MedicationDetailView key={id} id={id} onBack={canReturn ? () => navigate(-1) : null} />;
}

function MenuForMedication({ disabled, onEdit, onDelete }) {
  return <div className="medication-admin">
    <Button variant="secondary" disabled={disabled} onClick={onEdit}>Medikament bearbeiten</Button>
    <Menu trigger={<button type="button" className="workplace-button" disabled={disabled} aria-haspopup="menu">Weitere Aktionen</button>}>
      <Menu.Item label="Medikament löschen" onClick={onDelete} danger />
    </Menu>
  </div>;
}

export function MedicationDetailView({ id, compact = false, initialMedication = null, onBack, onBooked, detailLinkState, onOpenDetail, onBookingChange }) {
  const navigate = useNavigate();
  const [medication, setMedication] = useState(initialMedication);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyUpdatedAt, setHistoryUpdatedAt] = useState(null);
  const [historyStale, setHistoryStale] = useState(false);
  const historyGeneration = useRef(0);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [stockAction, setStockAction] = useState(null);
  const [stockAmount, setStockAmount] = useState('');
  const [isStockUpdating, setIsStockUpdating] = useState(false);
  const stockKey = stockBookingKey(getCurrentUser()?.id, id);
  const [pendingStock, setPendingStock] = useState(() => readStockBooking(stockKey));
  const stockInFlight = useRef(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isPhotoDeleteModalOpen, setIsPhotoDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(!initialMedication);
  const fetchGeneration = useRef(0);

  const refreshHistory = async () => {
    const generation = ++historyGeneration.current;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const result = await api.getMedicationHistory(id, compact ? 1 : undefined);
      if (generation !== historyGeneration.current) return;
      setHistory(result.history);
      setNextCursor(result.next_cursor);
      setHistoryUpdatedAt(new Date().toISOString());
      setHistoryStale(false);
    } catch (err) {
      if (generation === historyGeneration.current) {
        setHistoryError(err.message);
        setHistoryStale(true);
      }
    } finally {
      if (generation === historyGeneration.current) setHistoryLoading(false);
    }
  };

  const fetchMedication = async () => {
    const generation = ++fetchGeneration.current;
    setError('');
    try {
      const { medication } = await api.getMedication(id);
      if (generation !== fetchGeneration.current) return;
      setMedication(medication);
      setUpdatedAt(new Date().toISOString());
      return medication;
    } catch (err) {
      if (generation === fetchGeneration.current) setError(err.message);
    } finally {
      if (generation === fetchGeneration.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMedication();
    refreshHistory();
    return () => { fetchGeneration.current++; historyGeneration.current++; };
  }, [id]);

  const online = useLiveRefresh(() => {
    if (history.length > 50) {
      setHistoryStale(true);
      return fetchMedication();
    }
    return Promise.all([fetchMedication(), refreshHistory()]);
  }, isEditModalOpen || Boolean(stockAction) || photoUploading || isDeleting || historyLoading);
  const loadOlderHistory = async () => {
    if (historyLoading) return;
    const generation = ++historyGeneration.current;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const result = await api.getMedicationHistory(id, 50, nextCursor);
      if (generation !== historyGeneration.current) return;
      setHistory(prev => [...prev, ...result.history]);
      setNextCursor(result.next_cursor);
    } catch (err) {
      if (generation === historyGeneration.current) setHistoryError(err.message);
    } finally {
      if (generation === historyGeneration.current) setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (!feedback) return;
    const timeout = setTimeout(() => setFeedback(''), 4000);
    return () => clearTimeout(timeout);
  }, [feedback]);

  const openStockDialog = action => {
    setError('');
    setStockAmount(pendingStock ? String(pendingStock.amount) : action === 'set_stock' ? String(medication?.current_stock ?? '') : '');
    setStockAction(pendingStock?.action ?? action);
    onBookingChange?.(true);
  };

  const closeStockDialog = () => {
    setStockAction(null);
    onBookingChange?.(false);
  };

  const handleStockSubmit = async event => {
    event.preventDefault();
    if (stockInFlight.current) return;
    const amount = Number(stockAmount);
    const isPackage = stockAction === 'add_package';
    if (!Number.isFinite(amount) || (isPackage ? amount <= 0 : amount < 0)) {
      setError(isPackage ? 'Packungsgröße muss größer als 0 sein' : 'Bestand darf nicht negativ sein');
      return;
    }
    stockInFlight.current = true;
    setIsStockUpdating(true);
    setError('');
    try {
      let operation = pendingStock;
      if (!operation) {
        operation = { action: stockAction, amount, key: newStockOperationKey() };
        try {
          saveStockBooking(stockKey, operation);
        } catch {
          setError('Vorgang konnte im Browser nicht gespeichert werden. Es wurde nichts gesendet.');
          return;
        }
        setPendingStock(operation);
      }
      const result = await api.updateStock(id, operation.action, operation.amount, operation.key);
      if (!pendingStock) setMedication(result.medication);
      clearStockBooking(stockKey);
      setPendingStock(null);
      const [current] = await Promise.all([fetchMedication(), refreshHistory()]);
      const message = isPackage ? 'Packung wurde hinzugefügt.' : 'Bestand wurde aktualisiert.';
      if (!compact) setFeedback(message);
      closeStockDialog();
      setStockAmount('');
      onBooked?.(message, current || (!pendingStock ? result.medication : null));
    } catch (err) {
      if ([400, 404, 409].includes(err.status)) {
        clearStockBooking(stockKey);
        setPendingStock(null);
        setError(err.message);
      } else {
        setError(UNCLEAR_STOCK);
      }
    } finally {
      stockInFlight.current = false;
      setIsStockUpdating(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setError('');
    try {
      await api.deleteMedication(id);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
      setIsDeleteModalOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePhotoUpload = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    setPhotoUploading(true);
    setError('');
    try {
      await api.uploadMedicationPhoto(id, file);
      await fetchMedication();
      setFeedback('Foto wurde hochgeladen.');
    } catch (err) {
      setError(err.message);
    } finally {
      setPhotoUploading(false);
      event.target.value = '';
    }
  };

  const handlePhotoDelete = async () => {
    setPhotoUploading(true);
    setError('');
    try {
      await api.deleteMedicationPhoto(id);
      await fetchMedication();
      setFeedback('Foto wurde gelöscht.');
      setIsPhotoDeleteModalOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleUpdate = async data => {
    setIsUpdating(true);
    setError('');
    try {
      await api.updateMedication(id, data);
      await fetchMedication();
      setIsEditModalOpen(false);
      setFeedback('Medikament wurde aktualisiert.');
    } catch (err) {
      throw err;
    } finally {
      setIsUpdating(false);
    }
  };

  const historyView = (
    <section className="medication-history">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={compact ? 'inspector-history-title' : 'text-xl font-semibold'}>{compact ? 'Letzte Bestandsbewegung' : 'Bestandsbewegungen'}</h2>
        </div>
        {(!compact || historyError) && <Button variant="secondary" onClick={refreshHistory}>
          Verlauf aktualisieren
        </Button>}
      </div>
      <DataFreshness updatedAt={historyUpdatedAt} online={online} />
      {historyStale && <p role="status" className="text-sm text-amber-800">Verlauf möglicherweise veraltet.</p>}
      <ul className="space-y-3 text-sm text-gray-600">
        {history.map(entry => (
          <li
            key={entry.id}
            className="medication-history-entry"
          >
            <span className="font-medium text-gray-800">{HISTORY_LABELS[entry.action] || entry.action}</span>
            <span className="text-gray-500">
              {entry.old_stock} → {entry.new_stock}
            </span>
            <span className="text-xs text-gray-400">{formatDateTime(entry.timestamp)}</span>
          </li>
        ))}
        {historyLoading && !history.length && <li>Verlauf wird geladen …</li>}
        {!historyLoading && !historyError && !history.length && <li className="text-sm text-gray-500">Keine Historie vorhanden.</li>}
      </ul>
      {historyError && <p role="alert" className="mt-3 text-rose-700">{historyError}</p>}
      {!compact && nextCursor && <Button variant="secondary" className="mt-4" onClick={loadOlderHistory} disabled={historyLoading}>
        {historyLoading ? 'Lade ältere Einträge …' : 'Ältere Einträge laden'}
      </Button>}
        </section>
  );

  const Container = compact ? 'section' : 'main';

  return (
    <div className={compact ? 'stock-inspector' : 'detail-shell'}>
      {feedback && (
        <div role="status" className="fixed bottom-4 left-4 right-4 z-[60] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 shadow-lg sm:bottom-auto sm:left-auto sm:top-20 sm:max-w-sm">
          {feedback}
        </div>
      )}
      <Container className={compact ? 'inspector-content' : 'workplace-main detail-main'} aria-label={compact ? 'Ausgewähltes Medikament' : undefined}>
        <DataFreshness updatedAt={updatedAt} online={online} />
        {!compact && (
          <div className="detail-navigation">
            <Button variant="ghost" onClick={onBack || (() => navigate('/dashboard'))}>
              {onBack ? '← Zurück' : '← Zum Bestand'}
            </Button>
            <MenuForMedication disabled={!medication}
              onEdit={() => setIsEditModalOpen(true)}
              onDelete={() => setIsDeleteModalOpen(true)} />
          </div>
        )}
        {error && !stockAction && <p role="alert" className="workplace-alert">{error}</p>}
        {pendingStock && !stockAction && medication && (
          <div className="rounded-md bg-amber-50 p-3 text-sm">
            <p role="status">{UNCLEAR_STOCK}</p>
            <Button onClick={() => openStockDialog(pendingStock.action)}>Buchung wiederholen</Button>
          </div>
        )}
        {loading && <p role="status" className="workplace-empty text-gray-600">Medikament wird geladen …</p>}
        {!loading && !medication && <p className="workplace-empty text-gray-700">Dieses Medikament ist nicht verfügbar.</p>}
        {compact ? medication && <>
          <div className="inspector-heading">
            <h2>{medication.name}</h2>
            <MedicationStatus status={medication.warning_status} />
          </div>
          <dl className="inspector-facts">
            <div><dt>Aktueller Bestand</dt><dd>{medication.current_stock}</dd></div>
            <div><dt>Reichweite</dt><dd>{formatReach(medication)}</dd></div>
            <div><dt>Leerstandsdatum</dt><dd>{formatDepletionDate(medication.depletion_date)}</dd></div>
          </dl>
          <div className="inspector-actions">
            <Button disabled={Boolean(pendingStock)} onClick={() => openStockDialog('add_package')}>Packung hinzufügen</Button>
            <Button variant="secondary" disabled={Boolean(pendingStock)} onClick={() => openStockDialog('set_stock')}>Bestand setzen</Button>
            <Link className="workplace-link" to={`/medication/${id}`} state={detailLinkState} onClick={onOpenDetail}>Medikament öffnen →</Link>
          </div>
          {historyView}
        </> : (
          <MedicationDetail
            medication={medication}
            onAddPackage={() => openStockDialog('add_package')}
            onSetStock={() => openStockDialog('set_stock')}
            onPhotoUpload={handlePhotoUpload}
            onPhotoDelete={() => setIsPhotoDeleteModalOpen(true)}
            photoUploading={photoUploading}
          >
            {historyView}
          </MedicationDetail>
        )}
        <Modal
          isOpen={isEditModalOpen}
          onClose={() => !isUpdating && setIsEditModalOpen(false)}
          title="Medikament bearbeiten"
        >
          <MedicationForm
            initialData={medication}
            isEditMode={true}
            onSubmit={handleUpdate}
            isSubmitting={isUpdating}
            onSuccess={() => setIsEditModalOpen(false)}
          />
        </Modal>
        <Modal
          isOpen={Boolean(stockAction)}
          onClose={() => !isStockUpdating && closeStockDialog()}
          title={stockAction === 'add_package' ? 'Packung hinzufügen' : 'Bestand setzen'}
        >
          <form className="space-y-4" onSubmit={handleStockSubmit}>
            <label className="flex flex-col gap-1 text-sm font-medium text-gray-800">
              {stockAction === 'add_package' ? 'Packungsgröße (Tabletten)' : 'Neuer Bestand'}
              <input
                type="number"
                min="0"
                max="10000"
                step="any"
                inputMode="decimal"
                value={stockAmount}
                readOnly={Boolean(pendingStock) || isStockUpdating}
                aria-describedby={error || (pendingStock && !isStockUpdating) ? 'stock-message' : undefined}
                onChange={event => setStockAmount(event.target.value)}
                className="min-h-11 rounded-lg border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
                required
              />
            </label>
            {(error || (pendingStock && !isStockUpdating)) && (
              <p id="stock-message" role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-600">{error || UNCLEAR_STOCK}</p>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={closeStockDialog} disabled={isStockUpdating}>
                {pendingStock ? 'Schließen' : 'Abbrechen'}
              </Button>
              <Button type="submit" disabled={isStockUpdating}>
                {isStockUpdating ? 'Speichere...' : pendingStock ? 'Buchung wiederholen' : 'Bestätigen'}
              </Button>
            </div>
          </form>
        </Modal>
        <Modal
          isOpen={isPhotoDeleteModalOpen}
          onClose={() => !photoUploading && setIsPhotoDeleteModalOpen(false)}
          title="Foto löschen"
        >
          <div className="space-y-5">
            <p className="text-gray-700">Möchtest du das hinterlegte Packungsfoto löschen?</p>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={() => setIsPhotoDeleteModalOpen(false)} disabled={photoUploading}>
                Abbrechen
              </Button>
              <button
                type="button"
                onClick={handlePhotoDelete}
                disabled={photoUploading}
                className="min-h-11 rounded-lg bg-rose-600 px-4 py-2 font-medium text-white transition hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:opacity-60"
              >
                {photoUploading ? 'Lösche...' : 'Foto löschen'}
              </button>
            </div>
          </div>
        </Modal>
        <Modal
          isOpen={isDeleteModalOpen}
          onClose={() => !isDeleting && setIsDeleteModalOpen(false)}
          title="Medikament löschen"
        >
          <div className="space-y-5">
            <p className="text-gray-700">
              Möchtest du <strong>{medication?.name}</strong> inklusive der gesamten Bestandshistorie endgültig löschen?
            </p>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={() => setIsDeleteModalOpen(false)} disabled={isDeleting}>
                Abbrechen
              </Button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="min-h-11 rounded-lg bg-rose-600 px-4 py-2 font-medium text-white transition hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:opacity-60"
              >
                {isDeleting ? 'Lösche...' : 'Endgültig löschen'}
              </button>
            </div>
          </div>
        </Modal>
      </Container>
    </div>
  );
}

export default MedicationDetailPage;

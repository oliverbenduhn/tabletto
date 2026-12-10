import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router-dom';
import MedicationList from '../components/Medications/MedicationList';
import { STATUS_LABELS } from '../components/Medications/MedicationStatus';
import MedicationForm from '../components/Medications/MedicationForm';
import Modal from '../components/Common/Modal';
import Button from '../components/Common/Button';
import Replenishment from '../components/Dashboard/Replenishment';
import StatusDistribution from '../components/Dashboard/StatusDistribution';
import DataFreshness from '../components/Common/DataFreshness';
import { MedicationDetailView } from './MedicationDetailPage';
import { projectionOrigin } from '../utils/depletionDate';
import api from '../services/api';
import useLiveRefresh from '../hooks/useLiveRefresh';

const desktopPane = '(min-width: 1050px)';
const statusOptions = [['all', 'Alle'], ...Object.entries(STATUS_LABELS)];

function DashboardPage({ replenishment = false }) {
  const route = useLocation();
  const viewState = useOutletContext();
  const snapshot = useRef(viewState.current[route.key]);
  const detailLinkState = { medicationOrigin: route.key };
  useLayoutEffect(() => {
    if (!snapshot.current) window.scrollTo(0, 0);
  }, []);
  const [medications, setMedications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [preferencesError, setPreferencesError] = useState('');
  const [searchTerm, setSearchTerm] = useState(snapshot.current?.searchTerm ?? '');
  const [statusFilter, setStatusFilter] = useState(snapshot.current?.statusFilter ?? 'all');
  const [viewMode, setViewMode] = useState(snapshot.current?.viewMode ?? 'grid');
  const [sortBy, setSortBy] = useState(snapshot.current?.sortBy ?? 'name-asc');
  const [horizon, setHorizon] = useState(snapshot.current?.horizon ?? 28);
  const [selectedId, setSelectedId] = useState(snapshot.current?.selectedId ?? null);
  const [pendingInspectorBooking, setPendingInspectorBooking] = useState(false);
  const [hasDesktopPane, setHasDesktopPane] = useState(() => matchMedia(desktopPane).matches);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [replenishmentModalOpen, setReplenishmentModalOpen] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [preferencesSettled, setPreferencesSettled] = useState(replenishment);
  const [savingPreference, setSavingPreference] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const fetchGeneration = useRef(0);

  const fetchMedications = async (background = false) => {
    const generation = ++fetchGeneration.current;
    if (!background) setLoading(true);
    try {
      const { medications: result } = await api.getMedications();
      if (generation !== fetchGeneration.current) return;
      setMedications(result);
      setLoaded(true);
      setUpdatedAt(new Date().toISOString());
      setLoadError('');
    } catch (error) {
      if (generation === fetchGeneration.current) setLoadError(error.message);
    } finally {
      if (generation === fetchGeneration.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMedications();
    return () => { fetchGeneration.current++; };
  }, []);

  useEffect(() => {
    const query = matchMedia(desktopPane);
    const update = () => setHasDesktopPane(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (replenishment) return;
    let active = true;
    api.getPreferences()
      .then(({ preferences }) => {
        if (!active) return;
        setViewMode(preferences?.dashboardView || 'grid');
        setPreferencesLoaded(true);
      })
      .catch(() => { if (active) setPreferencesError('Ansichtseinstellungen konnten nicht geladen werden.'); })
      .finally(() => { if (active) setPreferencesSettled(true); });
    return () => { active = false; };
  }, [replenishment]);

  useLayoutEffect(() => {
    if (loading || !preferencesSettled) return;
    if (snapshot.current) {
      window.scrollTo(0, snapshot.current.scroll);
      snapshot.current = null;
    }
  }, [loading, preferencesSettled]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = setTimeout(() => setFeedback(''), 6000);
    return () => clearTimeout(timeout);
  }, [feedback]);

  const online = useLiveRefresh(() => fetchMedications(true),
    isModalOpen || replenishmentModalOpen || pendingInspectorBooking);

  const rememberContext = () => {
    viewState.current[route.key] = {
      ...viewState.current[route.key], searchTerm, statusFilter, sortBy, viewMode, horizon,
      selectedId: selection?.id ?? selectedId, scroll: window.scrollY
    };
  };

  const selectMedication = (event, id) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
    if (hasDesktopPane) {
      event.preventDefault();
      if (!pendingInspectorBooking) setSelectedId(id);
    } else {
      rememberContext();
    }
  };

  async function changeView(nextView) {
    if (viewMode === nextView || savingPreference) return;
    setViewMode(nextView);
    if (!preferencesLoaded) return;
    setSavingPreference(true);
    setPreferencesError('');
    try {
      await api.updatePreferences({ dashboardView: nextView });
    } catch {
      setPreferencesError('Ansicht konnte nicht gespeichert werden.');
    } finally {
      setSavingPreference(false);
    }
  }

  async function updateReplenishment(action, items) {
    await api.updateReplenishment(action, items.map(med => ({ id: med.id, revision: med.replenishment_revision })));
    await fetchMedications(true);
  }

  async function bookReplenishment({ id, amount, key, replenishment: booking }) {
    await api.updateStock(id, 'add_package', amount, key, booking);
    await fetchMedications(true);
  }

  async function createMedication(form) {
    setIsSubmitting(true);
    try {
      const { photoFile, ...payload } = form;
      if (photoFile) await api.createMedicationWithPhoto(payload, photoFile);
      else await api.createMedication(payload);
      setFeedback(`${form.name || 'Medikament'} gespeichert.`);
      await fetchMedications();
    } finally {
      setIsSubmitting(false);
    }
  }

  const counts = useMemo(() => {
    const totals = { total: medications.length, critical: 0, warning: 0, good: 0 };
    for (const medication of medications) {
      if (Object.hasOwn(STATUS_LABELS, medication.warning_status)) totals[medication.warning_status]++;
    }
    return totals;
  }, [medications]);

  const shown = useMemo(() => {
    const query = searchTerm.toLocaleLowerCase('de');
    const result = medications.filter(med =>
      med.name.toLocaleLowerCase('de').includes(query) && (statusFilter === 'all' || med.warning_status === statusFilter));
    if (sortBy === 'stock') return result.sort((a, b) => b.current_stock - a.current_stock);
    if (sortBy === 'days') return result.sort((a, b) => (a.days_remaining ?? Infinity) - (b.days_remaining ?? Infinity));
    return result.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [medications, searchTerm, statusFilter, sortBy]);

  const selection = selectedId === null ? shown[0] : medications.find(med => med.id === selectedId);
  const selectionVisible = Boolean(selection && shown.some(med => med.id === selection.id));
  const inspectionId = selection?.id;

  function handleInspectorBooking(message, medication) {
    if (medication) setMedications(list => list.map(med => med.id === medication.id ? medication : med));
    setFeedback(message);
    void fetchMedications(true);
  }

  if (replenishment) return (
    <main className="workplace-main">
      <header className="workplace-heading">
        <div><h1>Nachschub</h1><p>Besorgungen vom Rezept bis zur Packungsbuchung verfolgen.</p></div>
      </header>
      <DataFreshness updatedAt={updatedAt} online={online} />
      {loadError && <p role="alert" className="workplace-alert">{loadError} <Button onClick={() => fetchMedications()}>Erneut laden</Button></p>}
      {loading && <p role="status">Nachschub wird geladen …</p>}
      {(loaded || !loading) && <Replenishment medications={medications} onAction={updateReplenishment} onBook={bookReplenishment}
        onRefresh={() => fetchMedications(true)} onModalChange={setReplenishmentModalOpen}
        detailLinkState={detailLinkState} onOpenDetail={rememberContext}
        initialView={viewState.current[route.key]?.replenishmentView}
        onViewChange={replenishmentView => {
          viewState.current[route.key] = { ...viewState.current[route.key], replenishmentView };
        }}
      />}
    </main>
  );

  return (
    <main className="workplace-main">
      <header className="workplace-heading">
        <div><h1>Bestandsübersicht</h1><p>Reichweiten vergleichen und Bestände buchen.</p></div>
        <Button onClick={() => setIsModalOpen(true)}><span aria-hidden="true">+</span> Medikament hinzufügen</Button>
      </header>
      <div className="workplace-freshness">
        <DataFreshness updatedAt={updatedAt} online={online} />
        <Button variant="ghost" onClick={() => fetchMedications()} disabled={loading}>Aktualisieren</Button>
      </div>
      {feedback && <p className="workplace-feedback" role="status">{feedback}</p>}
      {preferencesError && <p role="alert" className="workplace-alert">{preferencesError}</p>}
      {loadError && <p role="alert" className="workplace-alert">{loadError} <Button onClick={() => fetchMedications()}>Erneut laden</Button></p>}
      <div className="stock-workspace">
        <section className="stock-overview" aria-label="Medikamentenbestand">
          <div className="stock-toolbar">
            <div className="stock-filters" aria-label="Statusfilter">
              {statusOptions.map(([value, label]) => (
                <button type="button" key={value} aria-pressed={statusFilter === value} onClick={() => {
                  if (selection) setSelectedId(selection.id);
                  setStatusFilter(value);
                }}>{label} <span>{counts[value === 'all' ? 'total' : value]}</span></button>
              ))}
            </div>
            <div className="stock-controls">
              <input type="search" aria-label="Medikamente nach Name suchen" placeholder="Suche nach Name..." value={searchTerm}
                onChange={event => {
                  if (selection) setSelectedId(selection.id);
                  setSearchTerm(event.target.value);
                }} />
              <select aria-label="Sortierung" value={sortBy} onChange={event => setSortBy(event.target.value)}>
                <option value="name-asc">Name (A–Z)</option><option value="days">Reichweite</option><option value="stock">Bestand</option>
              </select>
              <div className="workplace-segments" aria-label="Bestandsansicht">
                <button type="button" aria-pressed={viewMode === 'list'} disabled={savingPreference} onClick={() => changeView('list')}>Liste</button>
                <button type="button" aria-pressed={viewMode === 'grid'} disabled={savingPreference} onClick={() => changeView('grid')}>Karten</button>
              </div>
            </div>
            {viewMode === 'list' && <div className="stock-horizon">
              <span>Zeithorizont</span>
              <div className="workplace-segments" aria-label="Zeithorizont der Leerstandsachse">
                {[14, 28, 56].map(days => <button key={days} type="button" aria-pressed={horizon === days} onClick={() => setHorizon(days)}>{days} Tage</button>)}
              </div>
            </div>}
          </div>
          {loading && !loaded && <p role="status" className="workplace-empty">Bestand wird geladen …</p>}
          {loaded && (!shown.length ? (
            <p className="workplace-empty">{searchTerm ? 'Keine Medikamente entsprechen deiner Suche.' : statusFilter !== 'all'
              ? 'Keine Medikamente für diesen Filter.' : 'Noch keine Medikamente vorhanden.'}</p>
          ) : (
            <MedicationList medications={shown} viewMode={viewMode} selected={inspectionId}
              horizon={horizon} origin={projectionOrigin(medications)} onOpen={selectMedication} linkState={detailLinkState} />
          ))}
        </section>
        {(hasDesktopPane || pendingInspectorBooking) && <aside className="stock-side" aria-label="Schnellansicht">
          {(selectionVisible || (pendingInspectorBooking && selection)) ? <MedicationDetailView key={inspectionId} id={inspectionId} compact
            initialMedication={selection} onBooked={handleInspectorBooking} detailLinkState={detailLinkState}
            onOpenDetail={rememberContext} onBookingChange={open => {
              if (open) setSelectedId(inspectionId);
              setPendingInspectorBooking(open);
            }} />
            : <p className="workplace-empty">{selection ? 'Ausgewähltes Medikament durch Suche oder Filter ausgeblendet.' : 'Wähle ein Medikament für die Schnellansicht.'}</p>}
        </aside>}
      </div>
      <StatusDistribution counts={counts} medications={medications} />
      <p className="stock-supply-link"><Link className="workplace-link" to="/replenishment">Zum Nachschub →</Link></p>
      <Modal isOpen={isModalOpen} onClose={() => !isSubmitting && setIsModalOpen(false)} title="Medikament hinzufügen">
        <MedicationForm onSubmit={createMedication} isSubmitting={isSubmitting} onSuccess={() => setIsModalOpen(false)} />
      </Modal>
    </main>
  );
}

export default DashboardPage;

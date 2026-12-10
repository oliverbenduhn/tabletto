import { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import deLocale from '@fullcalendar/core/locales/de';
import api from '../services/api';
import useLiveRefresh from '../hooks/useLiveRefresh';
import DataFreshness from '../components/Common/DataFreshness';
import MedicationStatus from '../components/Medications/MedicationStatus';
import { depletionDay } from '../utils/depletionDate';

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function CalendarPage() {
  const navigate = useNavigate();
  const route = useLocation();
  const viewState = useOutletContext();
  const initialDate = useRef(viewState.current[route.key]?.date);
  const initialScroll = useRef(viewState.current[route.key]?.scroll);
  useEffect(() => {
    if (initialScroll.current === undefined) window.scrollTo(0, 0);
  }, []);

  const [medications, setMedications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const [calendarView, setCalendarView] = useState('dayGridMonth');
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const calendarRef = useRef(null);
  const savedView = useRef(null);
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    loadMedications();
  }, []);

  useEffect(() => {
    const updateIsMobile = () => setIsMobile(window.innerWidth < 640);
    updateIsMobile();
    window.addEventListener('resize', updateIsMobile);
    return () => window.removeEventListener('resize', updateIsMobile);
  }, []);

  useEffect(() => {
    let active = true;
    api.getPreferences()
      .then(({ preferences }) => {
        if (!active) return;
        if (preferences?.calendarView) {
          savedView.current = preferences.calendarView;
          setCalendarView(preferences.calendarView);
        }
        setPreferencesLoaded(true);
      })
      .catch(() => { if (active) setError('Ansichtseinstellungen konnten nicht geladen werden.'); });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    const calendarApi = calendarRef.current?.getApi();
    if (calendarApi && calendarApi.view.type !== calendarView) {
      calendarApi.changeView(calendarView);
    }
  }, [calendarView, preferencesLoaded, loading]);

  useEffect(() => {
    if (!preferencesLoaded || savedView.current === calendarView) return;
    api.updatePreferences({ calendarView })
      .then(() => { savedView.current = calendarView; })
      .catch(() => setError('Kalenderansicht konnte nicht gespeichert werden.'));
  }, [calendarView, preferencesLoaded]);

  const loadMedications = async (background = false) => {
    try {
      if (!background) setLoading(true);
      const data = await api.getMedications();
      setMedications(data.medications || []);
      setUpdatedAt(new Date().toISOString());
      setError('');
    } catch (err) {
      setError('Fehler beim Laden der Medikamente: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const online = useLiveRefresh(() => loadMedications(true));

  // Konvertiere Medikamente in FullCalendar Events
  const events = useMemo(() => {
    return medications
      .filter(med => med.depletion_date)
      // Sortiere nach days_remaining (aufsteigend) - kritischste zuerst
      .sort((a, b) => (a.days_remaining ?? 999) - (b.days_remaining ?? 999))
      .map(med => ({
        id: String(med.id),
        title: med.name,
        start: depletionDay(med.depletion_date),
        allDay: true,
        url: `/medication/${med.id}`,
        classNames: ['workplace-calendar-event'],
        daysRemaining: med.days_remaining,
        extendedProps: {
          warningStatus: med.warning_status,
          daysRemaining: med.days_remaining,
          depletionDate: depletionDay(med.depletion_date)
        }
      }));
  }, [medications]);

  const handleEventClick = (info) => {
    if (info.jsEvent.metaKey || info.jsEvent.ctrlKey || info.jsEvent.shiftKey || info.jsEvent.altKey) return;
    info.jsEvent.preventDefault();
    viewState.current[route.key] = { date: localDateString(info.view.calendar.getDate()), scroll: window.scrollY };
    navigate(`/medication/${info.event.id}`, { state: { medicationOrigin: route.key } });
  };

  if (loading) {
    return <main className="workplace-main"><p role="status">Kalender wird geladen …</p></main>;
  }

  return (
    <main className="workplace-main workplace-calendar">
      <header className="workplace-heading">
        <div>
          <h1>Medikamenten-Kalender</h1>
          <p>Voraussichtliche Leerstände auf Basis deiner Medikamentenbestände.</p>
        </div>
      </header>
      <DataFreshness updatedAt={updatedAt} online={online} />
      {error && <p className="workplace-alert" role="alert">{error}</p>}
      <div className="calendar-surface">
          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin, listPlugin, interactionPlugin]}
            initialView={calendarView}
            initialDate={initialDate.current}
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,listMonth'
            }}
            locale={deLocale}
            buttonIcons={false}
            buttonHints={{ prev: 'Vorheriger Monat', next: 'Nächster Monat' }}
            buttonText={{
              prev: '‹',
              next: '›',
              today: 'Heute',
              month: 'Monat',
              week: 'Woche',
              list: 'Liste'
            }}
            events={events}
            eventClick={handleEventClick}
            eventOrder="daysRemaining"
            height="auto"
            firstDay={1}
            weekNumbers={!isMobile}
            weekText="KW"
            dayHeaderFormat={{ weekday: isMobile ? 'narrow' : 'short' }}
            displayEventTime={false}
            fixedWeekCount={false}
            showNonCurrentDates={false}
            datesSet={(arg) => {
              if (initialScroll.current !== undefined) {
                window.scrollTo(0, initialScroll.current);
                initialScroll.current = undefined;
              }
              if (preferencesLoaded && arg.view.type !== calendarView) {
                setCalendarView(arg.view.type);
              }
            }}
            eventContent={arg => {
              const { daysRemaining, depletionDate, warningStatus } = arg.event.extendedProps;
              const isList = arg.view.type.startsWith('list');
              // With custom eventContent, FullCalendar's list view delegates
              // its default anchor to the renderer. Day grid supplies its own.
              const EventBody = isList ? 'a' : 'span';
              return (
                <EventBody className="calendar-event-content" href={isList ? arg.event.url : undefined}>
                  <strong>{arg.event.title}</strong>
                  <MedicationStatus status={warningStatus} />
                  <span className="js-remaining-text" data-depletion-date={depletionDate}>
                    {isList ? `Voraussichtlich leer in ${Math.max(0, Math.round(daysRemaining))} Tagen` : 'Voraussichtlich leer'}
                  </span>
                </EventBody>
              );
            }}
            dayMaxEvents={isMobile ? 2 : false}
            windowResizeDelay={100}
          />
        </div>

      <div className="calendar-legend">
        <p><MedicationStatus status="critical" /> Unter der individuellen Warngrenze</p>
        <p><MedicationStatus status="warning" /> Unter 14 Tagen oberhalb der Warngrenze</p>
        <p><MedicationStatus status="good" /> Ausreichende Reichweite</p>
      </div>
    </main>
  );
}

export default CalendarPage;

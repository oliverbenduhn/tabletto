import { useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import CalendarPage from './pages/CalendarPage';
import MedicationDetailPage from './pages/MedicationDetailPage';
import SettingsPage from './pages/SettingsPage';
import PrivateRoute from './components/Layout/PrivateRoute';
import Header from './components/Layout/Header';
import NotFoundPage from './pages/NotFoundPage';

function Workplace() {
  const viewState = useRef({});
  return <>
    <Header />
    <Outlet context={viewState} />
  </>;
}

function App() {
  return (
    <>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<PrivateRoute><Workplace /></PrivateRoute>}>
            <Route path="/dashboard" element={<DashboardPage key="stock" />} />
            <Route path="/replenishment" element={<DashboardPage key="replenishment" replenishment />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/medication/:id" element={<MedicationDetailPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
      <footer className="legal-footer">
        <a href="https://legal.benduhn.de/impressum/" target="_blank" rel="noopener">Impressum</a>
        &middot;
        <a href="https://legal.benduhn.de/datenschutz/" target="_blank" rel="noopener">Datenschutz</a>
      </footer>
    </>
  );
}

export default App;

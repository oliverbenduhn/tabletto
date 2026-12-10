import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import api from '../../services/api';
import Menu from '../Common/Menu';
import ImportExportDialog from '../Common/ImportExportDialog';
import packageJson from '../../../package.json';
import { getCurrentUser } from '../../services/auth';

function Header() {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const [showImportExport, setShowImportExport] = useState(false);

  const handleLogout = async () => {
    await api.logout();
    navigate('/login');
  };

  return (
    <>
      <header className="workplace-header">
        <Link to="/dashboard" className="workplace-wordmark">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M3 4h18v16H3zM6 8h12M6 12h12M6 16h8" />
          </svg>
          Tabletto
        </Link>
        <nav aria-label="Hauptnavigation" className="workplace-nav">
          <NavLink to="/dashboard">Bestand</NavLink>
          <NavLink to="/replenishment">Nachschub</NavLink>
          <NavLink to="/calendar">Kalender</NavLink>
        </nav>
        <div className="workplace-account">
          <NavLink to="/settings" className="workplace-settings">Einstellungen</NavLink>
          <Menu trigger={<button className="workplace-menu" aria-label="Hauptmenü öffnen" aria-haspopup="menu">
            <span aria-hidden="true">{user?.email?.charAt(0).toUpperCase() || 'T'}</span>
          </button>}>
            <p className="workplace-account-caption">{user?.email}<small>Tabletto {packageJson.version}</small></p>
            <Menu.Item label="Dashboard" onClick={() => navigate('/dashboard')} />
            <Menu.Item label="Kalender" onClick={() => navigate('/calendar')} />
            <Menu.Item label="Einstellungen" onClick={() => navigate('/settings')} />
            <Menu.Item label="Import / Export" onClick={() => setShowImportExport(true)} />
            <Menu.Item label="Logout" onClick={handleLogout} danger />
          </Menu>
        </div>
      </header>
      <ImportExportDialog
        isOpen={showImportExport}
        onClose={() => setShowImportExport(false)}
        onImportSuccess={() => window.location.reload()}
      />
    </>
  );
}

export default Header;

import { Link, useLocation } from 'react-router-dom';
import './Layout.css';

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const location = useLocation();

  return (
    <div className="layout">
      <nav className="navbar">
        <div className="navbar-brand">
          <h1>ShortOmatic</h1>
        </div>
        <div className="navbar-links">
          <Link to="/" className={location.pathname === '/' ? 'active' : ''}>
            Series
          </Link>
          <Link to="/episodes" className={location.pathname.startsWith('/episodes') ? 'active' : ''}>
            Episodes
          </Link>
          <Link to="/queue" className={location.pathname === '/queue' ? 'active' : ''}>
            Queue
          </Link>
          <Link to="/credits" className={location.pathname === '/credits' ? 'active' : ''}>
            Credits
          </Link>
          <Link to="/settings" className={location.pathname === '/settings' ? 'active' : ''}>
            Settings
          </Link>
        </div>
      </nav>
      <main className="main-content">
        {children}
      </main>
    </div>
  );
}

'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSidebar } from './SidebarContext';

const PAGE_NAMES: Record<string, string> = {
  '/attendance': 'ATTENDANCE',
  '/attendance-report': 'REPORT',
  '/classes': 'CLASSES',
  '/dashboard': 'DASHBOARD',
  '/events': 'EVENTS',
  '/students': 'STUDENTS',
  '/users': 'USERS',
};

function getPageName(pathname: string | null) {
  const normalizedPath = pathname?.split('?')[0] || '';

  if (!normalizedPath || normalizedPath === '/') return '';

  if (PAGE_NAMES[normalizedPath]) return PAGE_NAMES[normalizedPath];
  if (normalizedPath.startsWith('/events/')) {
    return normalizedPath.includes('/attendance') ? 'ATTENDANCE' : 'EVENTS';
  }
  if (normalizedPath.startsWith('/students/')) return 'STUDENTS';
  if (normalizedPath.startsWith('/attendance/')) return 'ATTENDANCE';

  return '';
}

export default function Navbar({ username }: { username: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { setIsOpen } = useSidebar();
  const [loggingOut, setLoggingOut] = useState(false);
  const [currentDateTime, setCurrentDateTime] = useState('');
  const [isMobile, setIsMobile] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/logout', { method: 'POST' });
      router.push('/');
    } finally {
      setLoggingOut(false);
    }
  };

  useEffect(() => {
    const updateDateTime = () => {
      const now = new Date();
      const date = now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const time = now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setCurrentDateTime(`${date} • ${time}`);
    };

    const updateViewport = () => setIsMobile(window.innerWidth < 992);

    updateDateTime();
    updateViewport();
    const interval = window.setInterval(updateDateTime, 1000);
    window.addEventListener('resize', updateViewport);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  const toggleSidebar = () => setIsOpen((value) => !value);

  return (
    <nav
      className="navbar sticky-top app-navbar"
      style={{
        background: 'var(--brand-dark)',
        paddingLeft: '20px',
        paddingRight: '20px',
        minHeight: '70px',
        width: '100%',
        boxSizing: 'border-box',
        zIndex: 1001,
      }}
    >
      <div
        className="app-navbar-content"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div className="app-navbar-brand" style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'white', fontSize: '1.1rem', fontWeight: '700', flexWrap: 'wrap' }}>
          {isMobile && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="btn btn-sm"
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', padding: '0.35rem 0.6rem' }}
              aria-label="Toggle navigation"
            >
              ☰
            </button>
          )}
          <span
            aria-hidden
            style={{
              width: '9px',
              height: '9px',
              borderRadius: '50%',
              background: 'var(--brand)',
              display: 'inline-block',
              flexShrink: 0,
            }}
          />
          <span style={{ fontFamily: 'var(--font-mono)' }}>NEW LIFE KIDS</span>
          <span
            className="app-navbar-page-name"
            style={{
              color: 'var(--muted)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.8rem',
              fontWeight: 600,
              letterSpacing: '0.04em',
            }}
          >
            {getPageName(pathname)}
          </span>
        </div>

        <div
          className="app-navbar-datetime"
          style={{
            flex: 1,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            color: 'var(--muted)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.82rem',
            fontWeight: 500,
            letterSpacing: '0.02em',
            gap: '10px',
            minWidth: 0,
            textAlign: 'center',
          }}
        >
          {username && (
            <span
              style={{
                color: 'var(--muted)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                fontWeight: 500,
                letterSpacing: '0.02em',
              }}
            >
              {username}
            </span>
          )}
          <span>{currentDateTime}</span>
        </div>

        <div className="app-navbar-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', fontWeight: 600 }}
          >
            {loggingOut ? 'Logging out…' : 'Logout'}
          </button>
        </div>
      </div>
    </nav>
  );
}
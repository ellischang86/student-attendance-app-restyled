'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useSidebar } from './SidebarContext';

const NAV_LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: '📊' },
  { href: '/attendance', label: 'Attendance', icon: '✓' },
  { href: '/attendance-report', label: 'Report', icon: '📋' },
  { href: '/students', label: 'Students', icon: '👥' },
  { href: '/classes', label: 'Classes', icon: '📚' },
];

export default function Sidebar({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const { isOpen, isPinned, isHovering, setIsHovering, setIsOpen } = useSidebar();
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const updateViewport = () => setIsMobile(window.innerWidth < 992);
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  // Keep the sidebar compact and use icon tooltips only.
  const shouldBeOpen = isMobile ? isOpen : (isPinned || isHovering || isOpen);
  const collapsedWidth = 64;
  const expandedWidth = 220;
  const sidebarWidth = isMobile ? (shouldBeOpen ? 280 : 0) : (isPinned ? expandedWidth : collapsedWidth);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => setIsHovering(true), 120);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setIsHovering(false);
  };

  const isActive = (href: string) =>
    pathname === href || (href !== '/dashboard' && pathname?.startsWith(href));

  return (
    <>
      {isMobile && shouldBeOpen && (
        <div
          aria-label="Close sidebar"
          onClick={() => setIsOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(17, 24, 39, 0.45)',
            zIndex: 999,
          }}
        />
      )}

      {/* Sidebar */}
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{
          position: 'fixed',
          left: isMobile ? (shouldBeOpen ? 0 : '-100%') : 0,
          top: 0,
          width: `${sidebarWidth}px`,
          height: '100vh',
          background: 'var(--brand-dark)',
          zIndex: 1000,
          transition: isMobile ? 'transform 0.25s ease' : 'width 0.25s ease',
          transform: isMobile ? (shouldBeOpen ? 'translateX(0)' : 'translateX(-100%)') : 'none',
          display: 'flex',
          flexDirection: 'column',
          paddingTop: '70px',
          overflowY: 'auto',
          overflowX: 'hidden',
          boxShadow: isMobile ? '0 12px 32px rgba(15, 23, 42, 0.25)' : 'none',
        }}
      >
        {/* Navigation Links */}
        <nav style={{ flex: 1, padding: '20px 0' }}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {(isAdmin ? NAV_LINKS : NAV_LINKS.filter((link) => link.href === '/attendance')).map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-label={link.label}
                  onClick={() => {
                    if (isMobile) {
                      setIsOpen(false);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: isMobile ? 'flex-start' : 'center',
                    padding: isMobile ? '15px 22px' : '15px 0',
                    gap: isMobile ? '12px' : 0,
                    color: isActive(link.href) ? 'var(--accent)' : 'rgba(255,255,255,0.7)',
                    textDecoration: 'none',
                    background: isActive(link.href) ? 'rgba(255,255,255,0.1)' : 'transparent',
                    borderLeft: isActive(link.href) ? '3px solid var(--accent)' : '3px solid transparent',
                    transition: 'all 0.2s ease',
                    whiteSpace: 'nowrap',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive(link.href)) {
                      (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.05)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive(link.href)) {
                      (e.currentTarget as HTMLElement).style.background = 'transparent';
                    }
                  }}
                  title={link.label}
                >
                  <span aria-hidden="true" style={{ fontSize: '1.2rem', minWidth: '25px' }}>{link.icon}</span>
                  {isMobile && <span>{link.label}</span>}
                </Link>
              </li>
            ))}

            {isAdmin && (
              <li>
                <Link
                  href="/events"
                  aria-label="Events"
                  onClick={() => {
                    if (isMobile) {
                      setIsOpen(false);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: isMobile ? 'flex-start' : 'center',
                    padding: isMobile ? '15px 22px' : '15px 0',
                    gap: isMobile ? '12px' : 0,
                    color: isActive('/events') ? 'var(--accent)' : 'rgba(255,255,255,0.7)',
                    textDecoration: 'none',
                    background: isActive('/events') ? 'rgba(255,255,255,0.1)' : 'transparent',
                    borderLeft: isActive('/events') ? '3px solid var(--accent)' : '3px solid transparent',
                    transition: 'all 0.2s ease',
                    whiteSpace: 'nowrap',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive('/events')) {
                      (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.05)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive('/events')) {
                      (e.currentTarget as HTMLElement).style.background = 'transparent';
                    }
                  }}
                  title="Events"
                >
                  <span aria-hidden="true" style={{ fontSize: '1.2rem', minWidth: '25px' }}>🎉</span>
                  {isMobile && <span>Events</span>}
                </Link>
              </li>
            )}
            {isAdmin && (
              <li>
                <Link
                  href="/users"
                  aria-label="Users"
                  onClick={() => {
                    if (isMobile) setIsOpen(false);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: isMobile ? 'flex-start' : 'center',
                    padding: isMobile ? '15px 22px' : '15px 0',
                    gap: isMobile ? '12px' : 0,
                    color: isActive('/users') ? 'var(--accent)' : 'rgba(255,255,255,0.7)',
                    textDecoration: 'none',
                    background: isActive('/users') ? 'rgba(255,255,255,0.1)' : 'transparent',
                    borderLeft: isActive('/users') ? '3px solid var(--accent)' : '3px solid transparent',
                    transition: 'all 0.2s ease',
                    whiteSpace: 'nowrap',
                  }}
                  title="Users"
                >
                  <span aria-hidden="true" style={{ fontSize: '1.2rem', minWidth: '25px' }}>👤</span>
                  {isMobile && <span>Users</span>}
                </Link>
              </li>
            )}
          </ul>
        </nav>
      </div>
    </>
  );
}

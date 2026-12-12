'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { SidebarProvider, useSidebar } from '@/components/SidebarContext';
import { CLIENT_SESSION_KEY } from '@/lib/client-session';

function ClientLayoutContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mustStartAtLogin = useRef(pathname !== '/');
  const [role, setRole] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [verifiedPathname, setVerifiedPathname] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const { isPinned } = useSidebar();

  // Hide navbar and sidebar on login page
  const isLoginPage = pathname === '/';

  useEffect(() => {
    let active = true;
    const updateViewport = () => setIsMobile(window.innerWidth < 992);
    updateViewport();
    window.addEventListener('resize', updateViewport);

    if (isLoginPage) {
      mustStartAtLogin.current = false;
    } else {
      const fetchUser = async () => {
        try {
          if (mustStartAtLogin.current) {
            window.sessionStorage.removeItem(CLIENT_SESSION_KEY);
            const logoutResponse = await fetch('/api/logout', { method: 'POST' });
            if (!logoutResponse.ok) throw new Error('Could not clear the previous session.');
            if (active) router.replace('/');
            return;
          }

          if (window.sessionStorage.getItem(CLIENT_SESSION_KEY) !== '1') {
            const logoutResponse = await fetch('/api/logout', { method: 'POST' });
            if (!logoutResponse.ok) throw new Error('Could not clear the previous session.');
            if (active) router.replace('/');
            return;
          }

          const res = await fetch('/api/me', { cache: 'no-store' });
          if (!res.ok) throw new Error('Session verification request failed.');
          const data = await res.json();
          if (active && data.user) {
            setRole(data.user.role);
            setVerifiedPathname(pathname);
          } else if (active) {
            window.sessionStorage.removeItem(CLIENT_SESSION_KEY);
            const logoutResponse = await fetch('/api/logout', { method: 'POST' });
            if (!logoutResponse.ok) throw new Error('Could not clear the expired session.');
            if (active) router.replace('/');
          }
        } catch (error) {
          console.error('Session verification failed:', error);
          if (active) {
            window.sessionStorage.removeItem(CLIENT_SESSION_KEY);
            router.replace('/');
          }
        } finally {
          if (active) setIsLoading(false);
        }
      };

      void fetchUser();
    }

    return () => {
      active = false;
      window.removeEventListener('resize', updateViewport);
    };
  }, [isLoginPage, pathname, router]);

  if (!isLoginPage && (isLoading || verifiedPathname !== pathname)) {
    return <div role="status" aria-live="polite" className="p-3">Checking your session…</div>;
  }

  if (isLoginPage) {
    return <>{children}</>;
  }

  // Calculate sidebar width based on state
  const sidebarWidth = isMobile ? 0 : (isPinned ? 220 : 64);

  return (
    <>
      <Navbar />
      <Sidebar isAdmin={role === 'admin'} />
      <div
        style={{
          marginLeft: isMobile ? 0 : `${sidebarWidth}px`,
          marginTop: isMobile ? '0' : '20px',
          padding: isMobile ? '1rem' : '1.25rem',
          minHeight: 'calc(100vh - 70px)',
          transition: 'margin-left 0.3s ease',
          boxSizing: 'border-box',
        }}
      >
        {children}
      </div>
    </>
  );
}

export default function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <ClientLayoutContent>{children}</ClientLayoutContent>
    </SidebarProvider>
  );
}

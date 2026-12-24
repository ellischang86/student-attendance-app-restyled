'use client';

import { ReactNode, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { SidebarProvider, useSidebar } from '@/components/SidebarContext';

function ClientLayoutContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [username, setUsername] = useState('');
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

    if (!isLoginPage) {
      const fetchUser = async () => {
        try {
          const res = await fetch('/api/me', { cache: 'no-store' });
          if (!res.ok) throw new Error('Session verification request failed.');
          const data = await res.json();
          if (
            active &&
            data.user &&
            (data.user.role === 'admin' || data.user.role === 'teacher')
          ) {
            setRole(data.user.role);
            setUsername(typeof data.user.username === 'string' ? data.user.username : '');
            if (data.user.role === 'teacher' && pathname !== '/attendance') {
              router.replace('/attendance');
              return;
            }
            setVerifiedPathname(pathname);
          } else if (active) {
            const logoutResponse = await fetch('/api/logout', { method: 'POST' });
            if (!logoutResponse.ok) throw new Error('Could not clear the expired session.');
            if (active) router.replace('/');
          }
        } catch (error) {
          console.error('Session verification failed:', error);
          if (active) {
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
      <Navbar username={username} />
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

'use client';

import { ReactNode, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { SidebarProvider, useSidebar } from '@/components/SidebarContext';

function ClientLayoutContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [role, setRole] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const { isOpen, isPinned, isHovering } = useSidebar();

  // Hide navbar and sidebar on login page
  const isLoginPage = pathname === '/';

  useEffect(() => {
    const updateViewport = () => setIsMobile(window.innerWidth < 992);
    updateViewport();
    window.addEventListener('resize', updateViewport);

    if (!isLoginPage) {
      const fetchUser = async () => {
        try {
          const res = await fetch('/api/me');
          const data = await res.json();
          if (data.user) {
            setRole(data.user.role);
          }
        } catch {
          // silently ignore
        } finally {
          setIsLoading(false);
        }
      };

      fetchUser();
    } else {
      setIsLoading(false);
    }

    return () => window.removeEventListener('resize', updateViewport);
  }, [isLoginPage]);

  if (isLoading && !isLoginPage) {
    return <div>{children}</div>;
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

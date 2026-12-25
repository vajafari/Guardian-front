import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Footer } from './Footer';
import { SideMenu } from './SideMenu';
import { DeviceResultsDialog } from './DeviceResultsDialog';
import { RequireMenuAccess } from './RequireMenuAccess';
import { MenuAccessProvider } from '../context/MenuAccessProvider';
import { UnreadNotificationsProvider } from '../context/UnreadNotificationsProvider';

export function DashboardLayout() {
  const [isSideMenuOpen, setSideMenuOpen] = useState(true);

  return (
    <MenuAccessProvider>
      <UnreadNotificationsProvider>
        <div className="flex h-dvh flex-col overflow-hidden bg-gray-100 dark:bg-gray-950 [&>footer]:shrink-0 [&>header]:shrink-0">
          <Header isSideMenuOpen={isSideMenuOpen} onToggleSideMenu={() => setSideMenuOpen((open) => !open)} />
          <div className="flex min-h-0 flex-1 rtl:flex-row-reverse">
            <main className="min-w-0 flex-1 overflow-auto p-4 sm:p-6 md:p-8">
              <RequireMenuAccess>
                <Outlet />
              </RequireMenuAccess>
            </main>
            <SideMenu isOpen={isSideMenuOpen} />
          </div>
          <Footer />
          <DeviceResultsDialog />
        </div>
      </UnreadNotificationsProvider>
    </MenuAccessProvider>
  );
}

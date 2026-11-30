import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Footer } from './Footer';
import { SideMenu } from './SideMenu';
import { DeviceResultsDialog } from './DeviceResultsDialog';
import { RequireMenuAccess } from './RequireMenuAccess';
import { MenuAccessProvider } from '../context/MenuAccessProvider';

export function DashboardLayout() {
  return (
    <MenuAccessProvider>
      <div className="min-h-svh flex flex-col bg-gray-100 dark:bg-gray-950">
        <Header />
        <div className="flex-1 flex rtl:flex-row-reverse">
          <main className="flex-1 p-4 sm:p-6 md:p-8 min-w-0">
            <RequireMenuAccess>
              <Outlet />
            </RequireMenuAccess>
          </main>
          <SideMenu />
        </div>
        <Footer />
        <DeviceResultsDialog />
      </div>
    </MenuAccessProvider>
  );
}

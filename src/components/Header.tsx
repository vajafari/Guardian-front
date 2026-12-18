import { useTranslation } from 'react-i18next';
import { HiOutlineMenu } from 'react-icons/hi';
import { NotificationBell } from './NotificationBell';
import { UserMenu } from './UserMenu';
import { Button } from './ui';

const HEADER_HEIGHT = 64;

export function Header({ isSideMenuOpen, onToggleSideMenu }: { isSideMenuOpen: boolean; onToggleSideMenu: () => void }) {
  const { t } = useTranslation();
  const menuLabel = t(isSideMenuOpen ? 'menu.closeMainMenu' : 'menu.openMainMenu');

  return (
    <header className="header border-b border-gray-200 dark:border-gray-700">
      <div className="header-wrapper" style={{ height: HEADER_HEIGHT }}>
        <div className="header-action header-action-start">
          <Button type="button" size="sm" variant="plain" icon={<HiOutlineMenu aria-hidden="true" />}
            aria-controls="dashboard-side-menu" aria-expanded={isSideMenuOpen}
            aria-label={menuLabel} title={menuLabel} onClick={onToggleSideMenu} />
          <span className="text-xl font-bold text-primary">Guardian</span>
        </div>
        <div className="header-action header-action-end">
          <NotificationBell />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

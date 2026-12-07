import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { menuCodesForPath } from '../data/menuAccess';
import { useMenuAccess } from '../context/useMenuAccess';
import { Card, Spinner } from './ui';

/** Renders the page only if the user's group holds a menu that unlocks the current path. */
export function RequireMenuAccess({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { isReady, canAccess } = useMenuAccess();

  if (!isReady) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size={28} />
      </div>
    );
  }

  if (!canAccess(menuCodesForPath(pathname))) {
    return (
      <Card>
        <h1 className="mb-2">{t('noAccess.title')}</h1>
        <p className="text-gray-500 dark:text-gray-400">{t('noAccess.message')}</p>
      </Card>
    );
  }

  return <>{children}</>;
}

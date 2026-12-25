import { useContext } from 'react';
import { UnreadNotificationsContext, type UnreadNotificationsValue } from './unreadNotificationsContext';

export function useUnreadNotifications(): UnreadNotificationsValue {
  const context = useContext(UnreadNotificationsContext);
  if (!context) {
    throw new Error('useUnreadNotifications must be used within an UnreadNotificationsProvider');
  }
  return context;
}

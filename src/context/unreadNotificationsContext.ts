import { createContext } from 'react';

export interface UnreadNotificationsValue {
  /** Due unread system messages of the signed-in user; null until the server first answers. */
  count: number | null;
  /** Grows after every mark-as-read made here, so an open list knows to reload even when the count came out the same. */
  version: number;
  /** Asks the server for the count again now. */
  refresh: () => void;
  /** Marks these messages read, then refreshes the count. Throws when the server refuses. */
  markAsRead: (notificationReceiveInfoIds: string[]) => Promise<void>;
}

export const UnreadNotificationsContext = createContext<UnreadNotificationsValue | undefined>(undefined);

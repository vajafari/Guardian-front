import { useTranslation } from 'react-i18next';
import { fitsBoard, type BoardKind, type DoorUsage } from '../types/buildingDoor';

/** Says why a board does not take the doors of some of these usages. While it takes all of them, nothing is shown. */
export function BoardKindHint({ boardKind, usages, className = '' }: { boardKind: BoardKind | null; usages: readonly DoorUsage[]; className?: string }) {
  const { t } = useTranslation();
  if (usages.every((usage) => fitsBoard(usage, boardKind))) return null;
  return (
    <p className={`text-xs ${boardKind === 'mixed' ? 'text-warning' : 'text-gray-500 dark:text-gray-400'} ${className}`}>
      {t(`buildingDoors.boardKinds.${boardKind}`)}
    </p>
  );
}

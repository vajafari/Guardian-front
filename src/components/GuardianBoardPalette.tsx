import { useTranslation } from 'react-i18next';
import type { DoorUsage } from '../types/buildingDoor';
import { fitsDoorUsage } from '../utils/doorEquipment';
import { PALETTE, PALETTE_TYPE, type PaletteItem } from '../utils/guardianBoardCanvasModel';

type Props = {
  /** The usages that a door may have with this licence. The box has only the doors of these usages, and a camera only when there are parking doors. */
  usages: readonly DoorUsage[];
  isBoardPlaced: boolean;
  disabled: boolean;
  onAdd: (item: PaletteItem) => void;
};

/** The box of the board designer: the elements that are dragged onto the canvas or added with a click. */
export function GuardianBoardPalette({ usages, isBoardPlaced, disabled, onAdd }: Props) {
  const { t } = useTranslation();
  const isOffered = (item: PaletteItem) => {
    switch (item.kind) {
      case 'board': return true;
      case 'door': return usages.includes(item.doorUsage);
      default: return usages.some((usage) => fitsDoorUsage(item.kind, usage));
    }
  };

  return (
    <section className="guardian-designer-palette" aria-label={t('boardDesigner.equipment')}>
      <h5>{t('boardDesigner.equipment')}</h5>
      {PALETTE.filter(isOffered).map((item) => {
        const { kind, labelKey, Icon } = item;
        // The board is added first, because every other element needs it. Once it is on the canvas it cannot be added again.
        const isDisabled = disabled || (kind === 'board') === isBoardPlaced;
        return (
          <button key={labelKey} type="button" className="guardian-palette-item" data-kind={kind} disabled={isDisabled} draggable={!isDisabled}
            onDragStart={(event) => {
              event.dataTransfer.setData(PALETTE_TYPE, labelKey);
              event.dataTransfer.effectAllowed = 'copy';
            }} onClick={() => onAdd(item)}>
            <Icon /><span>{t(labelKey)}</span>
          </button>
        );
      })}
    </section>
  );
}

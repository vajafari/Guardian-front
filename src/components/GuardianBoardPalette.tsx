import { useTranslation } from 'react-i18next';
import { HiChevronDown } from 'react-icons/hi';
import { useTreeExpansion } from '../hooks/useTreeExpansion';
import type { DoorUsage } from '../types/buildingDoor';
import { fitsDoorUsage, isEquipment } from '../utils/doorEquipment';
import { PALETTE, PALETTE_TYPE, type PaletteItem } from '../utils/guardianBoardCanvasModel';

type Props = {
  /** The usages that a door may have with this licence. The box has only the doors of these usages, and only the equipment they can have. */
  usages: readonly DoorUsage[];
  isBoardPlaced: boolean;
  disabled: boolean;
  onAdd: (item: PaletteItem) => void;
};

/** The box of the board designer: elements that are dragged onto the canvas or added with a click, in groups that open and close. */
export function GuardianBoardPalette({ usages, isBoardPlaced, disabled, onAdd }: Props) {
  const { t } = useTranslation();
  const groups = useTreeExpansion('');
  const isOffered = (item: PaletteItem) => (item.kind === 'door' ? usages.includes(item.data.doorUsage)
    : !isEquipment(item) || usages.some((usage) => fitsDoorUsage(item.kind, usage)));

  const renderItem = (item: PaletteItem) => {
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
  };

  return (
    <section className="guardian-designer-palette" aria-label={t('boardDesigner.equipment')}>
      <h5>{t('boardDesigner.equipment')}</h5>
      {PALETTE.map((entry) => {
        if (!('items' in entry)) return isOffered(entry) && renderItem(entry);
        const { labelKey, Icon, items, isOpenAtStart } = entry;
        const isOpen = groups.isOpen(labelKey, false, isOpenAtStart);
        return (
          <div key={labelKey} className="guardian-palette-group" data-open={isOpen}>
            <button type="button" className="guardian-palette-toggle" aria-expanded={isOpen} onClick={() => groups.set(labelKey, !isOpen)}>
              <Icon /><span>{t(labelKey)}</span><HiChevronDown aria-hidden="true" />
            </button>
            {isOpen && <div className="guardian-palette-items">{items.filter(isOffered).map(renderItem)}</div>}
          </div>
        );
      })}
    </section>
  );
}

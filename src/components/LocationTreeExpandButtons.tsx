import { useTranslation } from 'react-i18next';
import { HiOutlineChevronDoubleDown, HiOutlineChevronDoubleUp } from 'react-icons/hi';
import { Button } from './ui';

/** "Expand all" / "collapse all" for a location tree, same look as the buildings tree. */
export function LocationTreeExpandButtons({ onExpandAll, onCollapseAll, className = 'mb-2' }: {
  onExpandAll: () => void;
  onCollapseAll: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={`flex flex-wrap justify-end gap-2 ${className}`}>
      <Button type="button" size="xs" icon={<HiOutlineChevronDoubleDown />} onClick={onExpandAll}>
        {t('locations.expandAll')}
      </Button>
      <Button type="button" size="xs" icon={<HiOutlineChevronDoubleUp />} onClick={onCollapseAll}>
        {t('locations.collapseAll')}
      </Button>
    </div>
  );
}

import { useTranslation } from 'react-i18next';
import { HiOutlineChevronDoubleDown, HiOutlineChevronDoubleUp } from 'react-icons/hi';
import { Button } from './ui';

/** "Expand all" / "collapse all" of the checkbox tree (`CheckTree`), same look as the buildings tree. */
export function TreeExpandButtons({ onExpandAll, onCollapseAll }: { onExpandAll: () => void; onCollapseAll: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" size="xs" icon={<HiOutlineChevronDoubleDown />} onClick={onExpandAll}>
        {t('checkTree.expandAll')}
      </Button>
      <Button type="button" size="xs" icon={<HiOutlineChevronDoubleUp />} onClick={onCollapseAll}>
        {t('checkTree.collapseAll')}
      </Button>
    </div>
  );
}

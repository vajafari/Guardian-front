import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { HiChevronDown, HiChevronRight, HiOutlineEye, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { getBuildingById } from '../api/buildingService';
import type { Building } from '../types/building';
import type { BuildingFullInfo } from '../types/buildingFloor';
import type { BuildingUnit } from '../types/buildingUnit';
import { BuildingFloorFormDialog } from './BuildingFloorFormDialog';
import { BuildingUnitFormDialog } from './BuildingUnitFormDialog';
import { BuildingUnitViewDialog } from './BuildingUnitViewDialog';
import { Alert, Button, Spinner } from './ui';

interface BuildingTreeProps {
  buildings: Building[];
  onEdit: (building: Building) => void;
  onDelete: (building: Building) => void;
}

const nestedListClass = 'ms-4 space-y-1 border-s border-gray-200 ps-3 dark:border-gray-700 sm:ms-5';
const rowClass = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-700/40';
const detailLinkClass = 'grid size-8 shrink-0 place-items-center rounded-lg hover:text-primary focus-visible:outline-2 focus-visible:outline-primary';

function BranchToggle({ title, summary, expanded, controls, onToggle }: {
  title: string;
  summary: string;
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button type="button" aria-expanded={expanded} aria-controls={controls}
      aria-label={t(expanded ? 'buildings.tree.collapse' : 'buildings.tree.expand', { title })}
      className="flex min-w-0 flex-1 items-center gap-2 rounded text-start focus-visible:outline-2 focus-visible:outline-primary"
      onClick={onToggle}>
      <span className="grid size-7 shrink-0 place-items-center text-gray-500 dark:text-gray-400">
        {expanded ? <HiChevronDown aria-hidden="true" /> : <HiChevronRight className="rtl:rotate-180" aria-hidden="true" />}
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="font-semibold text-gray-900 [overflow-wrap:anywhere] dark:text-gray-100">{title}</span>
        <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400">{summary}</span>
      </span>
    </button>
  );
}

function BuildingBranch({ building, onEdit, onDelete, onViewUnit }: {
  building: Building;
  onEdit: BuildingTreeProps['onEdit'];
  onDelete: BuildingTreeProps['onDelete'];
  onViewUnit: (unit: BuildingUnit) => void;
}) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [details, setDetails] = useState<BuildingFullInfo | null>();
  const [expandedFloors, setExpandedFloors] = useState<ReadonlySet<string>>(() => new Set());
  const [adding, setAdding] = useState<{ type: 'floor' } | { type: 'unit'; floorId: string }>();
  const [revision, setRevision] = useState(0);
  const format = new Intl.NumberFormat(i18n.resolvedLanguage, { useGrouping: false });
  const buildingListId = `building-tree-${building.id}`;

  useEffect(() => {
    if (!expanded || details !== undefined) return;
    const controller = new AbortController();
    getBuildingById(building.id, controller.signal).then((result) => {
      if (!controller.signal.aborted) setDetails(result);
    }).catch(() => {
      if (!controller.signal.aborted) setDetails(null);
    });
    return () => controller.abort();
  }, [building.id, details, expanded, revision]);

  const refreshBranch = () => {
    setExpanded(true);
    setDetails(undefined);
    setRevision((value) => value + 1);
  };

  const toggleFloor = (id: string) => {
    setExpandedFloors((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <li>
      <div className={rowClass}>
        <BranchToggle title={building.title} expanded={expanded} controls={buildingListId}
          summary={t('buildings.tree.buildingNumber', { number: format.format(building.buildingNumber) })}
          onToggle={() => setExpanded((open) => !open)} />
        <div className="ms-auto flex shrink-0 items-center gap-1">
          <Button type="button" variant="plain" size="xs" icon={<HiOutlinePlus />}
            aria-label={t('buildings.tree.addFloorTo', { title: building.title })}
            title={t('buildings.tree.addFloorTo', { title: building.title })} onClick={() => setAdding({ type: 'floor' })}>
            {t('buildingFloors.addButton')}
          </Button>
          <Link to={`/buildings/${building.id}`} className={detailLinkClass}
            aria-label={t('buildings.tree.openDetails', { title: building.title })} title={t('buildings.tree.openDetails', { title: building.title })}>
            <HiOutlineEye aria-hidden="true" />
          </Link>
          <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
            aria-label={t('buildings.editTitle')} title={t('buildings.editTitle')} onClick={() => onEdit(building)} />
          <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
            aria-label={t('common.delete')} title={t('common.delete')} onClick={() => onDelete(building)} />
        </div>
      </div>
      <div id={buildingListId} hidden={!expanded}>
        {expanded && details === undefined && (
          <div className="ms-5 flex py-3" aria-busy="true"><Spinner size={18} /></div>
        )}
        {expanded && details === null && (
          <Alert type="danger" className="ms-5 my-2">
            <div className="flex flex-wrap items-center justify-between gap-2" role="alert">
              <span>{t('buildings.detail.loadError')}</span>
              <Button type="button" size="xs" onClick={refreshBranch}>{t('buildings.retry')}</Button>
            </div>
          </Alert>
        )}
        {expanded && details && (
          details.floorsFullInfo.length === 0 ? (
            <p className="ms-5 py-2 text-sm text-gray-500 dark:text-gray-400">{t('buildingFloors.empty')}</p>
          ) : (
            <ul className={nestedListClass}>
              {details.floorsFullInfo.map((floor) => {
                const floorExpanded = expandedFloors.has(floor.id);
                const unitsId = `building-tree-floor-${floor.id}`;
                const units = floor.unitsFullInfo ?? [];
                return (
                  <li key={floor.id}>
                    <div className={rowClass}>
                      <BranchToggle title={floor.title} expanded={floorExpanded} controls={unitsId}
                        summary={t('buildings.tree.floorNumber', { number: format.format(floor.floorActualNumber) })}
                        onToggle={() => toggleFloor(floor.id)} />
                      <div className="ms-auto flex shrink-0 items-center gap-1">
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlinePlus />}
                          aria-label={t('buildings.tree.addUnitTo', { title: floor.title })}
                          title={t('buildings.tree.addUnitTo', { title: floor.title })}
                          onClick={() => setAdding({ type: 'unit', floorId: floor.id })}>
                          {t('buildingUnits.addButton')}
                        </Button>
                        <Link to={`/floors/${floor.id}`} className={detailLinkClass}
                          aria-label={t('buildings.tree.openDetails', { title: floor.title })} title={t('buildings.tree.openDetails', { title: floor.title })}>
                          <HiOutlineEye aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                    <div id={unitsId} hidden={!floorExpanded}>
                      {floorExpanded && (
                        units.length === 0 ? (
                          <p className="ms-5 py-2 text-sm text-gray-500 dark:text-gray-400">{t('buildingUnits.empty')}</p>
                        ) : (
                          <ul className={nestedListClass}>
                            {units.map((unit) => (
                              <li key={unit.id}>
                                <button type="button" className={`${rowClass} w-full text-start focus-visible:outline-2 focus-visible:outline-primary`}
                                  title={t('buildingUnits.viewTitle')} onClick={() => onViewUnit(unit)}>
                                  <span className="font-medium text-gray-900 dark:text-gray-100">
                                    {t('buildings.tree.unitNumber', { number: format.format(unit.title) })}
                                  </span>
                                  <span className="text-xs text-gray-500 dark:text-gray-400">{t(`buildingUnits.unitTypes.${unit.unitType}`)}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        )}
      </div>
      {adding?.type === 'floor' && (
        <BuildingFloorFormDialog isOpen buildingId={building.id} floor={null}
          onClose={() => setAdding(undefined)} onSaved={refreshBranch} />
      )}
      {adding?.type === 'unit' && (
        <BuildingUnitFormDialog isOpen buildingFloorId={adding.floorId} unit={null}
          onClose={() => setAdding(undefined)} onSaved={() => {
            setExpandedFloors((current) => new Set([...current, adding.floorId]));
            refreshBranch();
          }} />
      )}
    </li>
  );
}

export function BuildingTree({ buildings, onEdit, onDelete }: BuildingTreeProps) {
  const [viewingUnit, setViewingUnit] = useState<BuildingUnit | null>(null);

  return (
    <>
      <ul className="space-y-1 rounded-xl border border-gray-200 p-2 dark:border-gray-700">
        {buildings.map((building) => (
          <BuildingBranch key={building.id} building={building} onEdit={onEdit} onDelete={onDelete} onViewUnit={setViewingUnit} />
        ))}
      </ul>
      <BuildingUnitViewDialog isOpen={viewingUnit !== null} unit={viewingUnit} onClose={() => setViewingUnit(null)} />
    </>
  );
}

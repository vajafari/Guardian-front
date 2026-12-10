import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  HiChevronDown,
  HiChevronRight,
  HiOutlineChevronDoubleDown,
  HiOutlineChevronDoubleUp,
  HiOutlineEye,
  HiOutlineHome,
  HiOutlineOfficeBuilding,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineTrash,
} from 'react-icons/hi';
import { HiOutlineSquare3Stack3D } from 'react-icons/hi2';
import { getBuildingById } from '../api/buildingService';
import { deleteBuildingFloor } from '../api/buildingFloorService';
import { deleteBuildingUnit } from '../api/buildingUnitService';
import type { Building } from '../types/building';
import { BuildingFloorError, type BuildingFloor, type BuildingFullInfo } from '../types/buildingFloor';
import { BuildingUnitError, type BuildingUnit } from '../types/buildingUnit';
import { BuildingFloorFormDialog } from './BuildingFloorFormDialog';
import { BuildingUnitFormDialog } from './BuildingUnitFormDialog';
import { BuildingUnitViewDialog } from './BuildingUnitViewDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { Alert, Button, Spinner } from './ui';

interface BuildingTreeProps {
  buildings: Building[];
  onEdit: (building: Building) => void;
  onDelete: (building: Building) => void;
}

const nestedListClass = 'ms-4 space-y-1 border-s border-gray-200 ps-3 dark:border-gray-700 sm:ms-5';
const rowClass = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-700/40';
const detailLinkClass = 'grid size-8 shrink-0 place-items-center rounded-lg hover:text-primary focus-visible:outline-2 focus-visible:outline-primary';

/** The add/edit/delete dialog a building branch has open. */
type BranchDialog =
  | { type: 'add-floor' }
  | { type: 'edit-floor'; floor: BuildingFloor }
  | { type: 'delete-floor'; floor: BuildingFloor }
  | { type: 'add-unit'; floorId: string }
  | { type: 'edit-unit'; floorId: string; unit: BuildingUnit }
  | { type: 'delete-unit'; unit: BuildingUnit };

// Each level gets its own icon and a step down in weight, so buildings, floors and units read apart at a glance.
const LEVEL_STYLES = {
  building: {
    Icon: HiOutlineOfficeBuilding,
    badge: 'size-7 rounded-lg bg-primary-subtle text-base text-primary',
    title: 'text-[0.9375rem] font-semibold text-gray-900 dark:text-gray-100',
  },
  floor: {
    Icon: HiOutlineSquare3Stack3D,
    badge: 'size-6 rounded-md bg-gray-100 text-[0.9375rem] text-gray-500 dark:bg-gray-700 dark:text-gray-300',
    title: 'text-sm font-medium text-gray-800 dark:text-gray-200',
  },
} as const;

function BranchToggle({ level, title, summary, expanded, controls, onToggle }: {
  level: keyof typeof LEVEL_STYLES;
  title: string;
  summary: string;
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const { Icon, badge, title: titleClass } = LEVEL_STYLES[level];
  return (
    <button type="button" aria-expanded={expanded} aria-controls={controls}
      aria-label={t(expanded ? 'buildings.tree.collapse' : 'buildings.tree.expand', { title })}
      className="flex min-w-0 flex-1 items-center gap-2 rounded text-start focus-visible:outline-2 focus-visible:outline-primary"
      onClick={onToggle}>
      <span className="grid size-7 shrink-0 place-items-center text-gray-500 dark:text-gray-400">
        {expanded ? <HiChevronDown aria-hidden="true" /> : <HiChevronRight className="rtl:rotate-180" aria-hidden="true" />}
      </span>
      <span className={`grid shrink-0 place-items-center ${badge}`}><Icon aria-hidden="true" /></span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className={`[overflow-wrap:anywhere] ${titleClass}`}>{title}</span>
        <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400">{summary}</span>
      </span>
    </button>
  );
}

function BuildingBranch({ building, expanded, onExpandedChange, isFloorExpanded, onFloorExpandedChange, onEdit, onDelete, onViewUnit }: {
  building: Building;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  isFloorExpanded: (floorId: string) => boolean;
  onFloorExpandedChange: (floorId: string, expanded: boolean) => void;
  onEdit: BuildingTreeProps['onEdit'];
  onDelete: BuildingTreeProps['onDelete'];
  onViewUnit: (unit: BuildingUnit) => void;
}) {
  const { t, i18n } = useTranslation();
  const [details, setDetails] = useState<BuildingFullInfo | null>();
  const [dialog, setDialog] = useState<BranchDialog>();
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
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
    onExpandedChange(true);
    setDetails(undefined);
    setRevision((value) => value + 1);
  };

  const openDialog = (next: BranchDialog) => {
    setDeleteError(null);
    setDialog(next);
  };

  const closeDialog = () => {
    setDialog(undefined);
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (dialog?.type !== 'delete-floor' && dialog?.type !== 'delete-unit') return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      if (dialog.type === 'delete-floor') await deleteBuildingFloor(dialog.floor.id);
      else await deleteBuildingUnit(dialog.unit.id);
      setDialog(undefined);
      refreshBranch();
    } catch (err) {
      setDeleteError(dialog.type === 'delete-floor'
        ? t(`buildingFloors.errors.${err instanceof BuildingFloorError ? err.code : 'unknown'}`)
        : t(`buildingUnits.errors.${err instanceof BuildingUnitError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <li className="py-2">
      <div className={rowClass}>
        <BranchToggle level="building" title={building.title} expanded={expanded} controls={buildingListId}
          summary={t('buildings.tree.buildingNumber', { number: format.format(building.buildingNumber) })}
          onToggle={() => onExpandedChange(!expanded)} />
        <div className="ms-auto flex shrink-0 items-center gap-1">
          <Button type="button" variant="plain" size="xs" icon={<HiOutlinePlus />}
            aria-label={t('buildings.tree.addFloorTo', { title: building.title })}
            title={t('buildings.tree.addFloorTo', { title: building.title })} onClick={() => openDialog({ type: 'add-floor' })}>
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
                const floorExpanded = isFloorExpanded(floor.id);
                const unitsId = `building-tree-floor-${floor.id}`;
                const units = floor.unitsFullInfo ?? [];
                return (
                  <li key={floor.id}>
                    <div className={rowClass}>
                      <BranchToggle level="floor" title={floor.title} expanded={floorExpanded} controls={unitsId}
                        summary={t('buildings.tree.floorNumber', { number: format.format(floor.floorActualNumber) })}
                        onToggle={() => onFloorExpandedChange(floor.id, !floorExpanded)} />
                      <div className="ms-auto flex shrink-0 items-center gap-1">
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlinePlus />}
                          aria-label={t('buildings.tree.addUnitTo', { title: floor.title })}
                          title={t('buildings.tree.addUnitTo', { title: floor.title })}
                          onClick={() => openDialog({ type: 'add-unit', floorId: floor.id })}>
                          {t('buildingUnits.addButton')}
                        </Button>
                        <Link to={`/floors/${floor.id}`} className={detailLinkClass}
                          aria-label={t('buildings.tree.openDetails', { title: floor.title })} title={t('buildings.tree.openDetails', { title: floor.title })}>
                          <HiOutlineEye aria-hidden="true" />
                        </Link>
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
                          aria-label={t('buildings.tree.editFloor', { title: floor.title })}
                          title={t('buildings.tree.editFloor', { title: floor.title })}
                          onClick={() => openDialog({ type: 'edit-floor', floor })} />
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                          aria-label={t('buildings.tree.deleteFloor', { title: floor.title })}
                          title={t('buildings.tree.deleteFloor', { title: floor.title })}
                          onClick={() => openDialog({ type: 'delete-floor', floor })} />
                      </div>
                    </div>
                    <div id={unitsId} hidden={!floorExpanded}>
                      {floorExpanded && (
                        units.length === 0 ? (
                          <p className="ms-5 py-2 text-sm text-gray-500 dark:text-gray-400">{t('buildingUnits.empty')}</p>
                        ) : (
                          <ul className={nestedListClass}>
                            {units.map((unit) => {
                              const number = format.format(unit.title);
                              return (
                                <li key={unit.id}>
                                  <div className={rowClass}>
                                    <button type="button"
                                      className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 rounded text-start focus-visible:outline-2 focus-visible:outline-primary"
                                      title={t('buildings.tree.viewUnit', { number })} onClick={() => onViewUnit(unit)}>
                                      <HiOutlineHome className="size-4 shrink-0 text-gray-400 dark:text-gray-500" aria-hidden="true" />
                                      <span className="text-sm font-normal text-gray-700 dark:text-gray-300">
                                        {t('buildings.tree.unitNumber', { number })}
                                      </span>
                                      <span className="text-xs text-gray-500 dark:text-gray-400">{t(`buildingUnits.unitTypes.${unit.unitType}`)}</span>
                                    </button>
                                    <div className="ms-auto flex shrink-0 items-center gap-1">
                                      <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
                                        aria-label={t('buildings.tree.editUnit', { number })} title={t('buildings.tree.editUnit', { number })}
                                        onClick={() => openDialog({ type: 'edit-unit', floorId: floor.id, unit })} />
                                      <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                                        aria-label={t('buildings.tree.deleteUnit', { number })} title={t('buildings.tree.deleteUnit', { number })}
                                        onClick={() => openDialog({ type: 'delete-unit', unit })} />
                                    </div>
                                  </div>
                                </li>
                              );
                            })}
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
      {(dialog?.type === 'add-floor' || dialog?.type === 'edit-floor') && (
        <BuildingFloorFormDialog isOpen buildingId={building.id} floor={dialog.type === 'edit-floor' ? dialog.floor : null}
          onClose={closeDialog} onSaved={refreshBranch} />
      )}
      {(dialog?.type === 'add-unit' || dialog?.type === 'edit-unit') && (
        <BuildingUnitFormDialog isOpen buildingFloorId={dialog.floorId} unit={dialog.type === 'edit-unit' ? dialog.unit : null}
          onClose={closeDialog} onSaved={() => {
            onFloorExpandedChange(dialog.floorId, true);
            refreshBranch();
          }} />
      )}
      {(dialog?.type === 'delete-floor' || dialog?.type === 'delete-unit') && (
        <ConfirmDialog isOpen
          message={dialog.type === 'delete-floor'
            ? t('buildingFloors.deleteConfirm', { title: dialog.floor.title })
            : t('buildingUnits.deleteConfirm', { title: format.format(dialog.unit.title) })}
          error={deleteError} isConfirming={isDeleting} onConfirm={confirmDelete} onClose={closeDialog} />
      )}
    </li>
  );
}

export function BuildingTree({ buildings, onEdit, onDelete }: BuildingTreeProps) {
  const { t } = useTranslation();
  const [viewingUnit, setViewingUnit] = useState<BuildingUnit | null>(null);
  const [expandedBuildings, setExpandedBuildings] = useState<ReadonlySet<string>>(() => new Set());
  // Floors follow the last "expand all" / "collapse all"; a floor toggled by hand keeps its own state.
  const [floorsExpandedByDefault, setFloorsExpandedByDefault] = useState(false);
  const [floorOverrides, setFloorOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map());

  const setBuildingExpanded = (id: string, expanded: boolean) => {
    setExpandedBuildings((current) => {
      const next = new Set(current);
      if (expanded) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const setFloorExpanded = (id: string, expanded: boolean) => {
    setFloorOverrides((current) => new Map(current).set(id, expanded));
  };

  const setAllExpanded = (expanded: boolean) => {
    setExpandedBuildings(expanded ? new Set(buildings.map((building) => building.id)) : new Set());
    setFloorsExpandedByDefault(expanded);
    setFloorOverrides(new Map());
  };

  return (
    <>
      <div className="mb-2 flex flex-wrap justify-end gap-2">
        <Button type="button" size="xs" icon={<HiOutlineChevronDoubleDown />} onClick={() => setAllExpanded(true)}>
          {t('buildings.tree.expandAll')}
        </Button>
        <Button type="button" size="xs" icon={<HiOutlineChevronDoubleUp />} onClick={() => setAllExpanded(false)}>
          {t('buildings.tree.collapseAll')}
        </Button>
      </div>
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 px-2 dark:divide-gray-700/70 dark:border-gray-700">
        {buildings.map((building) => (
          <BuildingBranch key={building.id} building={building}
            expanded={expandedBuildings.has(building.id)}
            onExpandedChange={(expanded) => setBuildingExpanded(building.id, expanded)}
            isFloorExpanded={(floorId) => floorOverrides.get(floorId) ?? floorsExpandedByDefault}
            onFloorExpandedChange={setFloorExpanded}
            onEdit={onEdit} onDelete={onDelete} onViewUnit={setViewingUnit} />
        ))}
      </ul>
      <BuildingUnitViewDialog isOpen={viewingUnit !== null} unit={viewingUnit} onClose={() => setViewingUnit(null)} />
    </>
  );
}

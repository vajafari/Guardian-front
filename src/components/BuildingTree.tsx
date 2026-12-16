import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useTreeExpansion } from '../hooks/useTreeExpansion';
import type { Building } from '../types/building';
import { BuildingFloorError, type BuildingFloor, type BuildingFullInfo } from '../types/buildingFloor';
import { BuildingUnitError, type BuildingUnit, type BuildingUnitSpace } from '../types/buildingUnit';
import { buildBuildingView, type BuildingTreeLabels, type BuildingView } from '../utils/buildingTreeView';
import { toSearchTokens } from '../utils/searchText';
import { OTHER_SPACE_ICON, SPACE_TYPE_ICONS } from '../utils/spaceTypeIcon';
import { BuildingFloorFormDialog } from './BuildingFloorFormDialog';
import { BuildingSpaceFormDialog } from './BuildingSpaceFormDialog';
import { BuildingUnitFormDialog } from './BuildingUnitFormDialog';
import { BuildingUnitViewDialog } from './BuildingUnitViewDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { TreeSearchBox } from './TreeSearchBox';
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
  | { type: 'add-space'; floorId: string }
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

/** A space as the tree lists it: its type's icon and «title (type)»; a space that is switched off is dimmed and marked. */
function SpaceRow({ space }: { space: BuildingUnitSpace }) {
  const { t } = useTranslation();
  const Icon = SPACE_TYPE_ICONS[space.spaceType] ?? OTHER_SPACE_ICON;
  const label = t('buildings.tree.spaceLabel', { title: space.title, type: t(`buildingSpaces.spaceTypes.${space.spaceType}`) });
  return (
    <li data-tree-space={space.id}>
      <div className={`${rowClass} ${space.isActive ? '' : 'opacity-60'}`} title={label}>
        <span className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <Icon className="size-[1.125rem] shrink-0 text-primary/80" aria-hidden="true" />
          <span className="text-sm font-normal text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300"><bdi>{label}</bdi></span>
          {!space.isActive && (
            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500 dark:bg-gray-700 dark:text-gray-300">
              {t('buildings.tree.inactiveSpace')}
            </span>
          )}
        </span>
      </div>
    </li>
  );
}

function SpaceList({ spaces }: { spaces: readonly BuildingUnitSpace[] }) {
  return (
    <ul className={nestedListClass}>
      {spaces.map((space) => <SpaceRow key={space.id} space={space} />)}
    </ul>
  );
}

function BuildingBranch({ building, details, view, expanded, onExpandedChange, isFloorExpanded, onFloorExpandedChange,
  isUnitExpanded, onUnitExpandedChange, onReload, onEdit, onDelete, onViewUnit }: {
  building: Building;
  /** `undefined` while it loads (or has not been asked for), `null` when it could not be loaded. */
  details: BuildingFullInfo | null | undefined;
  view: BuildingView | null;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  isFloorExpanded: (floorId: string, hasMatch: boolean) => boolean;
  onFloorExpandedChange: (floorId: string, expanded: boolean) => void;
  isUnitExpanded: (unitId: string, hasMatch: boolean) => boolean;
  onUnitExpandedChange: (unitId: string, expanded: boolean) => void;
  onReload: () => void;
  onEdit: BuildingTreeProps['onEdit'];
  onDelete: BuildingTreeProps['onDelete'];
  onViewUnit: (unit: BuildingUnit) => void;
}) {
  const { t, i18n } = useTranslation();
  const [dialog, setDialog] = useState<BranchDialog>();
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const format = new Intl.NumberFormat(i18n.resolvedLanguage, { useGrouping: false });
  const buildingListId = `building-tree-${building.id}`;

  const refreshBranch = () => {
    onExpandedChange(true);
    onReload();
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
        {expanded && details && view && (
          view.floors.length === 0 && view.looseSpaces.length === 0 ? (
            <p className="ms-5 py-2 text-sm text-gray-500 dark:text-gray-400">{t('buildingFloors.empty')}</p>
          ) : (
            <>
              {view.floors.length > 0 && (
                <ul className={nestedListClass}>
                  {view.floors.map(({ floor, units, spaces, open: floorHasMatch }) => {
                    const floorExpanded = isFloorExpanded(floor.id, floorHasMatch);
                    const unitsId = `building-tree-floor-${floor.id}`;
                    return (
                      <li key={floor.id}>
                        <div className={rowClass}>
                          <BranchToggle level="floor" title={floor.title} expanded={floorExpanded} controls={unitsId}
                            summary={t('buildings.tree.floorNumber', { number: format.format(floor.floorActualNumber) })}
                            onToggle={() => onFloorExpandedChange(floor.id, !floorExpanded)} />
                          {/* Two text buttons next to the icons: on a narrow screen they wrap inside the row instead of overflowing it. */}
                          <div className="ms-auto flex max-w-full flex-wrap items-center justify-end gap-1">
                            <Button type="button" variant="plain" size="xs" icon={<HiOutlinePlus />}
                              aria-label={t('buildings.tree.addUnitTo', { title: floor.title })}
                              title={t('buildings.tree.addUnitTo', { title: floor.title })}
                              onClick={() => openDialog({ type: 'add-unit', floorId: floor.id })}>
                              {t('buildingUnits.addButton')}
                            </Button>
                            <Button type="button" variant="plain" size="xs" icon={<HiOutlinePlus />}
                              aria-label={t('buildings.tree.addSpaceTo', { title: floor.title })}
                              title={t('buildings.tree.addSpaceTo', { title: floor.title })}
                              onClick={() => openDialog({ type: 'add-space', floorId: floor.id })}>
                              {t('buildingSpaces.addButton')}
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
                            units.length === 0 && spaces.length === 0 ? (
                              <p className="ms-5 py-2 text-sm text-gray-500 dark:text-gray-400">{t('buildingUnits.empty')}</p>
                            ) : (
                              <ul className={nestedListClass}>
                                {units.map(({ unit, spaces: unitSpaces, open: unitHasMatch }) => {
                                  const number = format.format(unit.title);
                                  const unitExpanded = isUnitExpanded(unit.id, unitHasMatch);
                                  const unitSpacesId = `building-tree-unit-${unit.id}`;
                                  const unitName = t('buildings.tree.unitNumber', { number });
                                  return (
                                    <li key={unit.id}>
                                      <div className={rowClass}>
                                        <div className="flex min-w-0 flex-1 items-center gap-1">
                                          {/* A unit with spaces opens to list them; one without keeps the same indent. */}
                                          {unitSpaces.length > 0 ? (
                                            <button type="button" aria-expanded={unitExpanded} aria-controls={unitSpacesId}
                                              aria-label={t(unitExpanded ? 'buildings.tree.collapse' : 'buildings.tree.expand', { title: unitName })}
                                              className="grid size-7 shrink-0 place-items-center rounded text-gray-500 focus-visible:outline-2 focus-visible:outline-primary dark:text-gray-400"
                                              onClick={() => onUnitExpandedChange(unit.id, !unitExpanded)}>
                                              {unitExpanded ? <HiChevronDown aria-hidden="true" /> : <HiChevronRight className="rtl:rotate-180" aria-hidden="true" />}
                                            </button>
                                          ) : (
                                            <span className="size-7 shrink-0" aria-hidden="true" />
                                          )}
                                          <button type="button"
                                            className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 rounded text-start focus-visible:outline-2 focus-visible:outline-primary"
                                            title={t('buildings.tree.viewUnit', { number })} onClick={() => onViewUnit(unit)}>
                                            <HiOutlineHome className="size-4 shrink-0 text-gray-400 dark:text-gray-500" aria-hidden="true" />
                                            <span className="text-sm font-normal text-gray-700 dark:text-gray-300">{unitName}</span>
                                            <span className="text-xs text-gray-500 dark:text-gray-400">{t(`buildingUnits.unitTypes.${unit.unitType}`)}</span>
                                            {unitSpaces.length > 0 && (
                                              <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400">
                                                {t('buildings.tree.spaceCount', { count: unit.spacesFullInfo?.length ?? unitSpaces.length })}
                                              </span>
                                            )}
                                          </button>
                                        </div>
                                        <div className="ms-auto flex shrink-0 items-center gap-1">
                                          <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
                                            aria-label={t('buildings.tree.editUnit', { number })} title={t('buildings.tree.editUnit', { number })}
                                            onClick={() => openDialog({ type: 'edit-unit', floorId: floor.id, unit })} />
                                          <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                                            aria-label={t('buildings.tree.deleteUnit', { number })} title={t('buildings.tree.deleteUnit', { number })}
                                            onClick={() => openDialog({ type: 'delete-unit', unit })} />
                                        </div>
                                      </div>
                                      <div id={unitSpacesId} hidden={!unitExpanded}>
                                        {unitExpanded && unitSpaces.length > 0 && <SpaceList spaces={unitSpaces} />}
                                      </div>
                                    </li>
                                  );
                                })}
                                {spaces.map((space) => <SpaceRow key={space.id} space={space} />)}
                              </ul>
                            )
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {view.looseSpaces.length > 0 && (
                <div className="ms-5 mt-2">
                  <p className="px-2 text-xs font-medium text-gray-500 dark:text-gray-400">{t('buildings.tree.spacesWithoutFloor')}</p>
                  <SpaceList spaces={view.looseSpaces} />
                </div>
              )}
            </>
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
      {dialog?.type === 'add-space' && (
        <BuildingSpaceFormDialog isOpen space={null} presetBuildingId={building.id} presetBuildingFloorId={dialog.floorId}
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
  const { t, i18n } = useTranslation();
  const [viewingUnit, setViewingUnit] = useState<BuildingUnit | null>(null);
  const [query, setQuery] = useState('');
  // The details of each building (floors, units, spaces): absent = not asked for, null = could not be loaded.
  const [details, setDetails] = useState<ReadonlyMap<string, BuildingFullInfo | null>>(() => new Map());
  const requested = useRef(new Set<string>());
  const versions = useRef(new Map<string, number>());
  const tokens = toSearchTokens(query);
  const searching = tokens.length > 0;
  // Buildings, floors and units follow the last "expand all" / "collapse all"; one toggled by hand keeps its own state.
  // A search has its own state: a node with a match below it is open on its own.
  const expansion = useTreeExpansion(tokens.join(' '));
  const format = new Intl.NumberFormat(i18n.resolvedLanguage, { useGrouping: false });

  const isExpanded = (id: string, hasMatch = false) => expansion.isOpen(id, hasMatch);
  const setExpanded = expansion.set;

  const loadBuilding = useCallback((id: string) => {
    if (requested.current.has(id)) return;
    requested.current.add(id);
    const version = versions.current.get(id) ?? 0;
    const finish = (result: BuildingFullInfo | null) => {
      // A reload asked for in the meantime makes this answer stale.
      if ((versions.current.get(id) ?? 0) === version) setDetails((current) => new Map(current).set(id, result));
    };
    getBuildingById(id).then(finish, () => finish(null));
  }, []);

  // The building is read again after a change below it (or by the retry button). A building that was read stays on screen until the
  // new answer comes, so the tree does not blink; one that failed shows its spinner again.
  const reloadBuilding = (id: string) => {
    versions.current.set(id, (versions.current.get(id) ?? 0) + 1);
    requested.current.delete(id);
    loadBuilding(id);
    setDetails((current) => {
      if (current.get(id) !== null) return current;
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  };

  // A building is read when it is opened; a search reads all of them, once.
  const { browse } = expansion;
  useEffect(() => {
    for (const building of buildings) {
      const isOpen = browse.byId.get(building.id) ?? browse.all ?? false;
      if ((searching || isOpen) && !details.has(building.id)) loadBuilding(building.id);
    }
  }, [buildings, browse, details, loadBuilding, searching]);

  const labels: BuildingTreeLabels = {
    building: (building) => `${building.title} ${t('buildings.tree.buildingNumber', { number: format.format(building.buildingNumber) })}`,
    floor: (floor) => `${floor.title} ${t('buildings.tree.floorNumber', { number: format.format(floor.floorActualNumber) })}`,
    unit: (unit) => `${t('buildings.tree.unitNumber', { number: format.format(unit.title) })} ${t(`buildingUnits.unitTypes.${unit.unitType}`)}`,
    space: (space) => `${t('buildings.tree.spaceLabel', { title: space.title, type: t(`buildingSpaces.spaceTypes.${space.spaceType}`) })} ${space.spaceNumber}`,
  };
  const branches = buildings.map((building) => {
    const info = details.get(building.id);
    return { building, info, view: info ? buildBuildingView(building, info, tokens, labels) : null };
  });
  // A search keeps the buildings that are still loading or failed (their row shows why) and those with a match.
  const shown = searching ? branches.filter(({ info, view }) => !info || view) : branches;
  const isSearchLoading = searching && branches.some(({ building }) => !details.has(building.id));

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <TreeSearchBox value={query} label={t('buildings.tree.searchLabel')} clearLabel={t('buildings.tree.clearSearch')}
          busy={isSearchLoading} onChange={setQuery} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" size="xs" icon={<HiOutlineChevronDoubleDown />} onClick={() => expansion.setAll(true)}>
            {t('buildings.tree.expandAll')}
          </Button>
          <Button type="button" size="xs" icon={<HiOutlineChevronDoubleUp />} onClick={() => expansion.setAll(false)}>
            {t('buildings.tree.collapseAll')}
          </Button>
        </div>
      </div>
      {searching && !isSearchLoading && shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400" role="status">{t('buildings.tree.noMatches')}</p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 px-2 dark:divide-gray-700/70 dark:border-gray-700">
          {shown.map(({ building, info, view }) => (
            <BuildingBranch key={building.id} building={building} details={info} view={view}
              expanded={isExpanded(building.id, view ? view.open : true)}
              onExpandedChange={(expanded) => setExpanded(building.id, expanded)}
              isFloorExpanded={isExpanded} onFloorExpandedChange={setExpanded}
              isUnitExpanded={isExpanded} onUnitExpandedChange={setExpanded}
              onReload={() => reloadBuilding(building.id)}
              onEdit={onEdit} onDelete={onDelete} onViewUnit={setViewingUnit} />
          ))}
        </ul>
      )}
      <BuildingUnitViewDialog isOpen={viewingUnit !== null} unit={viewingUnit} onClose={() => setViewingUnit(null)} />
    </>
  );
}

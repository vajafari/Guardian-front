import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { HiChevronDown, HiChevronRight, HiOutlineEye, HiOutlinePencil, HiOutlinePlus } from 'react-icons/hi';
import { listLocations } from '../api/locationService';
import { useMenuAccess } from '../context/useMenuAccess';
import { isTreeExpansionState, useTreeExpansion } from '../hooks/useTreeExpansion';
import { menuCodesForPath } from '../data/menuAccess';
import type { Location } from '../types/location';
import { buildLocationTree, filterLocationBranches, type MatchedBranch } from '../utils/locationHierarchy';
import { matchesSearchTokens, toSearchTokens } from '../utils/searchText';
import { Alert, Button, Card, Dialog, Spinner } from '../components/ui';
import { LocationForm } from '../components/LocationForm';
import { LocationTreeExpandButtons } from '../components/LocationTreeExpandButtons';
import { TreeSearchBox } from '../components/TreeSearchBox';

interface LocationTreeProps {
  branches: MatchedBranch[];
  /** Whether a branch is open: `matchBelow` = a location below it matched the search, `defaultOpen` = open before anything was pressed. */
  isOpen: (id: string, matchBelow: boolean, defaultOpen: boolean) => boolean;
  nested?: boolean;
  onExpand: (id: string, value: boolean) => void;
  onAdd: (location: Location) => void;
  onEdit: (location: Location) => void;
  canEdit: boolean;
}

function LocationTree({ branches, isOpen, nested = false, onExpand, onAdd, onEdit, canEdit }: LocationTreeProps) {
  const { t } = useTranslation();

  return (
    <ul className={nested ? 'ms-4 space-y-1 border-s border-gray-200 ps-3 dark:border-gray-700 sm:ms-5' : 'space-y-1'}>
      {branches.map(({ location, children, open }) => {
        const hasChildren = children.length > 0;
        const isExpanded = hasChildren && isOpen(location.id, Boolean(open), !nested);
        const title = location.title;
        const actionLabel = t(canEdit ? 'locations.editLocation' : 'locations.viewLocation', { title });

        return (
          <li key={location.id}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-700/40">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {hasChildren ? (
                  <button
                    type="button"
                    className="grid size-7 shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-primary dark:text-gray-400 dark:hover:bg-gray-700"
                    aria-label={t(isExpanded ? 'locations.collapseBranch' : 'locations.expandBranch', { title })}
                    aria-expanded={isExpanded}
                    onClick={() => onExpand(location.id, !isExpanded)}
                  >
                    {isExpanded ? <HiChevronDown aria-hidden="true" /> : <HiChevronRight className="rtl:rotate-180" aria-hidden="true" />}
                  </button>
                ) : <span className="w-7 shrink-0" aria-hidden="true" />}
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-semibold text-gray-900 [overflow-wrap:anywhere] dark:text-gray-100">{title}</span>
                  <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400" title={t('locations.fields.locationNumber')}>
                    <bdi>{location.locationNumber}</bdi>
                  </span>
                  {location.isAutoSyncDisabled && (
                    <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                      {t('locations.fields.isAutoSyncDisabled')}
                    </span>
                  )}
                </div>
              </div>
              <div className="ms-auto flex shrink-0 items-center gap-1">
                <Button type="button" variant="plain" size="xs" icon={<HiOutlinePlus />}
                  aria-label={t('locations.addChildTo', { title })} title={t('locations.addChildTo', { title })}
                  onClick={() => onAdd(location)}>
                  <span className="hidden sm:inline">{t('locations.addChild')}</span>
                </Button>
                <Button type="button" variant="plain" size="xs" icon={canEdit ? <HiOutlinePencil /> : <HiOutlineEye />}
                  aria-label={actionLabel} title={actionLabel}
                  onClick={() => onEdit(location)} />
              </div>
            </div>
            {isExpanded && (
              <LocationTree branches={children} isOpen={isOpen} nested onExpand={onExpand}
                onAdd={onAdd} onEdit={onEdit} canEdit={canEdit} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function LocationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { canEdit } = useMenuAccess();
  const canEditLocations = canEdit(menuCodesForPath('/locations'));
  const [locations, setLocations] = useState<Location[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [form, setForm] = useState<{ parent?: Location }>();
  const [query, setQuery] = useState('');
  const branches = useMemo(() => buildLocationTree(locations), [locations]);
  const tokens = useMemo(() => toSearchTokens(query), [query]);
  const searching = tokens.length > 0;
  // Open branches: as the user left them (the edit page hands the state back), and a state of its own for each search.
  const expansion = useTreeExpansion(tokens.join(' '), isTreeExpansionState(state) ? state : undefined);
  // A location is searched by its title, its number and its description.
  const shownBranches = useMemo<MatchedBranch[]>(() => searching
    ? filterLocationBranches(branches, (location) => matchesSearchTokens(`${location.title} ${location.locationNumber} ${location.description ?? ''}`, tokens))
    : branches,
  [branches, searching, tokens]);

  useEffect(() => {
    const controller = new AbortController();
    listLocations(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setLocations(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHasError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [reloadVersion]);

  const refresh = () => {
    setIsLoading(true);
    setHasError(false);
    setReloadVersion((version) => version + 1);
  };

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1>{t('locations.title')}</h1>
        <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />}
          onClick={() => setForm({})}>
          {t('locations.addButton')}
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10"><Spinner size={28} /></div>
      ) : hasError ? (
        <Alert type="danger">
          <div className="flex items-center justify-between gap-4">
            <span>{t('locations.loadError')}</span>
            <Button type="button" size="sm" onClick={refresh}>{t('locations.retry')}</Button>
          </div>
        </Alert>
      ) : locations.length === 0 ? (
        <p className="py-6 text-center text-gray-500 dark:text-gray-400">{t('locations.empty')}</p>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <TreeSearchBox value={query} label={t('locations.searchLabel')} clearLabel={t('locations.clearSearch')} onChange={setQuery} />
            <LocationTreeExpandButtons className="" onExpandAll={() => expansion.setAll(true)} onCollapseAll={() => expansion.setAll(false)} />
          </div>
          {searching && shownBranches.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400" role="status">{t('locations.noMatches')}</p>
          ) : (
            <div className="rounded-xl border border-gray-200 p-2 dark:border-gray-700">
              <LocationTree branches={shownBranches} isOpen={expansion.isOpen} onExpand={expansion.set} canEdit={canEditLocations}
                onAdd={(parent) => setForm({ parent })}
                onEdit={(location) => navigate(`/locations/${location.id}/edit`, { state: expansion.browse })} />
            </div>
          )}
        </>
      )}

      <Dialog isOpen={Boolean(form)} onClose={() => setForm(undefined)} onRequestClose={() => setForm(undefined)} width={480}>
        {form && (
          <>
            <h4 className="mb-4">{t(form.parent ? 'locations.addChild' : 'locations.addTitle')}</h4>
            <LocationForm parentLocation={form.parent} locations={locations} onCancel={() => setForm(undefined)}
              onSaved={() => {
                if (form.parent) expansion.set(form.parent.id, true);
                setForm(undefined);
                refresh();
              }} />
          </>
        )}
      </Dialog>
    </Card>
  );
}

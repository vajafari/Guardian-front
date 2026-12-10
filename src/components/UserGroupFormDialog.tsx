import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiChevronLeft, HiChevronRight, HiOutlineUsers } from 'react-icons/hi';
import { addUserGroup, listUserGroups, updateUserGroup } from '../api/userGroupService';
import { searchBuildings } from '../api/buildingService';
import { listLocations } from '../api/locationService';
import { listContractors } from '../api/contractorService';
import { searchPersonsByFullName } from '../api/personService';
import {
  UserGroupError,
  type AccessType,
  type MenuAccessType,
  type UserGroup,
  type UserGroupErrorCode,
  type UserGroupFullInfo,
} from '../types/userGroup';
import type { Building } from '../types/building';
import type { Location } from '../types/location';
import type { Contractor } from '../types/contractor';
import type { PersonSummary } from '../types/person';
import { groupMenuCatalogBySection, isActiveMenuGrant } from '../data/userGroupMenus';
import type { LocationTreeNode } from '../utils/locationHierarchy';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { LocationTreeSelect } from './LocationTreeSelect';
import { UserGroupPeopleDialog } from './UserGroupPeopleDialog';

interface UserGroupFormDialogProps {
  isOpen: boolean;
  userGroup: UserGroupFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

const ACCESS_TYPES: AccessType[] = [1, 2, 3, 4];
const ADMIN_ACCESS_TYPE: AccessType = 1;
const SOME_BUILDINGS_AND_PERSONS: AccessType = 4;
const MENU_ACCESS_TYPES: MenuAccessType[] = [0, 1, 2];
const MENU_SECTIONS = groupMenuCatalogBySection();
const EDIT_TABS = ['overview', 'access', 'menus'] as const;
const ACCESS_OPTIONS_PER_PAGE = 6;
const DIALOG_SCROLLBAR = '[scrollbar-width:thin] [scrollbar-color:var(--gray-400)_transparent] dark:[scrollbar-color:var(--gray-500)_transparent]';
type EditTab = (typeof EDIT_TABS)[number];

function personLabel(person: PersonSummary): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.personNumberOnDevice.toString();
}

function mergeOptions<T extends { id: string; title: string }>(
  assigned: T[],
  available: T[],
) {
  const options = new Map(assigned.filter(({ title }) => Boolean(title)).map((item) => [item.id, item]));
  for (const item of available) options.set(item.id, item);
  return [...options.values()];
}

function AccessOptions({ id, label, options, selectedValues, onChange, inline }: {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  selectedValues: string[];
  onChange: (selected: string[]) => void;
  inline: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  if (!inline) {
    return (
      <FormItem label={label} htmlFor={id}>
        <MultiSelectDropdown id={id} options={options} selectedValues={selectedValues} onChange={onChange} />
      </FormItem>
    );
  }

  const selected = new Set(selectedValues);
  const filter = query.trim().toLocaleLowerCase();
  const visibleOptions = filter ? options.filter((option) => option.label.toLocaleLowerCase().includes(filter)) : options;
  const totalPages = Math.max(1, Math.ceil(visibleOptions.length / ACCESS_OPTIONS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * ACCESS_OPTIONS_PER_PAGE;
  const pageOptions = visibleOptions.slice(start, start + ACCESS_OPTIONS_PER_PAGE);
  const isRtl = i18n.dir() === 'rtl';
  const format = new Intl.NumberFormat(i18n.resolvedLanguage);
  return (
    <fieldset id={id} className="flex min-w-0 flex-col rounded-lg border border-gray-200 px-3 pb-3 dark:border-gray-700">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {options.length > ACCESS_OPTIONS_PER_PAGE && (
        <Input type="search" value={query} onChange={(event) => {
          setQuery(event.target.value);
          setPage(1);
        }}
          aria-label={t('gridView.filterColumn', { column: label })} placeholder={t('gridView.filterPlaceholder')}
          className="mb-2" />
      )}
      <ul className="divide-y divide-gray-100 dark:divide-gray-700">
        {pageOptions.map((option) => {
          const checked = selected.has(option.value);
          return (
            <li key={option.value}>
              <label className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-700">
                <input type="checkbox" className="mt-0.5 shrink-0 accent-primary" checked={checked}
                  onChange={() => onChange(checked
                    ? selectedValues.filter((value) => value !== option.value)
                    : [...selectedValues, option.value])} />
                <span className="min-w-0 break-words">{option.label}</span>
              </label>
            </li>
          );
        })}
        {visibleOptions.length === 0 && <li className="px-2 py-2 text-sm text-gray-500">{t('userGroups.noAccessOptions')}</li>}
      </ul>
      {(selected.size > 0 || totalPages > 1) && (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-gray-600 dark:text-gray-300">
          {selected.size > 0 && <span>{t('common.selectedCount', { count: selected.size })}</span>}
          {totalPages > 1 && (
            <div className="ms-auto flex items-center gap-1">
              <Button type="button" size="xs" variant="plain" icon={isRtl ? <HiChevronRight /> : <HiChevronLeft />}
                aria-label={t('gridView.previous')} disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} />
              <span aria-live="polite">{t('gridView.pageOf', { page: format.format(currentPage), totalPages: format.format(totalPages) })}</span>
              <Button type="button" size="xs" variant="plain" icon={isRtl ? <HiChevronLeft /> : <HiChevronRight />}
                aria-label={t('gridView.next')} disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} />
            </div>
          )}
        </div>
      )}
    </fieldset>
  );
}

export function UserGroupFormDialog({ isOpen, userGroup, onClose, onSaved }: UserGroupFormDialogProps) {
  const { t, i18n } = useTranslation();
  const tabsId = useId();
  const [activeTab, setActiveTab] = useState<EditTab>('overview');
  const [title, setTitle] = useState('');
  const [accessType, setAccessType] = useState<AccessType>(SOME_BUILDINGS_AND_PERSONS);
  const [maxConcurrentSessions, setMaxConcurrentSessions] = useState('1');
  const [cidrPrefix, setCidrPrefix] = useState('');
  const [cidrPrefixLength, setCidrPrefixLength] = useState('');
  const [buildingIds, setBuildingIds] = useState<string[]>([]);
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [contractorIds, setContractorIds] = useState<string[]>([]);
  const [accessGroupIds, setAccessGroupIds] = useState<string[]>([]);
  const [menuAccessByCode, setMenuAccessByCode] = useState<Record<number, MenuAccessType>>({});

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [allUserGroups, setAllUserGroups] = useState<UserGroup[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<UserGroupErrorCode | null>(null);
  const [catalogError, setCatalogError] = useState(false);
  const [catalogRevision, setCatalogRevision] = useState(0);

  const isEdit = userGroup !== null;

  const reset = () => {
    setTitle(userGroup?.title ?? '');
    setAccessType(userGroup?.accessType ?? SOME_BUILDINGS_AND_PERSONS);
    setMaxConcurrentSessions(userGroup ? String(userGroup.maxConcurrentSessions) : '1');
    setCidrPrefix(userGroup?.cidrPrefix ?? '');
    setCidrPrefixLength(userGroup?.cidrPrefixLength ? String(userGroup.cidrPrefixLength) : '');
    setBuildingIds(userGroup?.userGroupBuildings.map((row) => row.buildingId) ?? []);
    setPersonIds(userGroup?.userGroupPersons.map((row) => row.personId) ?? []);
    setLocationIds([...new Set([
      ...(userGroup?.userGroupLocations ?? []).map(({ locationId }) => locationId),
      ...(userGroup?.userGroupLocationsFullInfo ?? []).map(({ locationId }) => locationId),
    ])]);
    setContractorIds(userGroup?.userGroupContractors.map((row) => row.contractorId) ?? []);
    setAccessGroupIds([...new Set([
      ...(userGroup?.userGroupAccesses ?? []).map(({ accessibleUserGroupId }) => accessibleUserGroupId),
      ...(userGroup?.userGroupAccessesFullInfo ?? []).map(({ accessibleUserGroupId }) => accessibleUserGroupId),
    ])]);
    setMenuAccessByCode(
      Object.fromEntries((userGroup?.userGroupMenus ?? []).filter(isActiveMenuGrant).map((row) => [row.menuCode, row.accessType])),
    );
    setError(null);
    setPeopleOpen(false);
    setActiveTab('overview');
  };

  useEffect(() => {
    if (isOpen) {
      reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, userGroup]);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    const { signal } = controller;
    setCatalogError(false);
    const load = <T,>(request: Promise<T[]>, apply: (entries: T[]) => void) => {
      void request.then((entries) => {
        if (!Array.isArray(entries)) throw new Error('Invalid user group options response');
        if (!signal.aborted) apply(entries);
      }).catch(() => {
        if (!signal.aborted) setCatalogError(true);
      });
    };
    load(searchBuildings(), setBuildings);
    load(listLocations(signal), setLocations);
    load(listContractors(), setContractors);
    if (!isEdit) load(searchPersonsByFullName('', { itemsPerPage: 500, signal }), setPersons);
    load(listUserGroups(), setAllUserGroups);
    return () => controller.abort();
  }, [isEdit, isOpen, catalogRevision]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const id = userGroup?.id ?? crypto.randomUUID();
    const isSomeBuildingsAndPersons = accessType === SOME_BUILDINGS_AND_PERSONS;
    const isAdminAccessType = accessType === ADMIN_ACCESS_TYPE;

    const payload = {
      id,
      title,
      accessType,
      maxConcurrentSessions: Number(maxConcurrentSessions),
      cidrPrefix: cidrPrefix || null,
      cidrPrefixLength: cidrPrefixLength ? Number(cidrPrefixLength) : null,
      userGroupBuildings: isSomeBuildingsAndPersons
        ? buildingIds.map((buildingId) => ({ userGroupId: id, buildingId }))
        : [],
      userGroupPersons: isSomeBuildingsAndPersons ? personIds.map((personId) => ({ userGroupId: id, personId })) : [],
      userGroupLocations: isAdminAccessType
        ? []
        : locationIds.map((locationId) => ({ userGroupId: id, locationId })),
      userGroupContractors: isAdminAccessType
        ? []
        : contractorIds.map((contractorId) => ({ userGroupId: id, contractorId })),
      userGroupMenus: isAdminAccessType
        ? []
        : Object.entries(menuAccessByCode)
            .map(([menuCode, menuAccessType]) => ({ userGroupId: id, menuCode: Number(menuCode), accessType: menuAccessType }))
            .filter(isActiveMenuGrant),
      userGroupAccesses: isAdminAccessType
        ? []
        : accessGroupIds.map((accessibleUserGroupId) => ({ userGroupId: id, accessibleUserGroupId })),
    };

    try {
      if (isEdit) {
        await updateUserGroup(payload);
      } else {
        await addUserGroup(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof UserGroupError ? err.code : 'unknown';
      setError(code);
      if (code === 'buildings-or-persons-required') setActiveTab('access');
      if (code === 'missing-fields' || code === 'title-invalid' || code === 'max-sessions-invalid' || code === 'cidr-invalid') {
        setActiveTab('overview');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const showBuildingsAndPersons = accessType === SOME_BUILDINGS_AND_PERSONS;
  const isAdmin = accessType === ADMIN_ACCESS_TYPE;
  const adminNote = <Alert type="info" className="mb-2">{t('userGroups.adminAccessNote')}</Alert>;
  const locationOptions = mergeOptions<LocationTreeNode>(
    (userGroup?.userGroupLocationsFullInfo ?? []).map(({ locationId, locationTitle }) => ({
      id: locationId, title: locationTitle, parentLocationId: null,
    })),
    locations,
  );
  const groupOptions = mergeOptions(
    (userGroup?.userGroupAccessesFullInfo ?? []).map(({ accessibleUserGroupId, accessibleUserGroupTitle }) => ({
      id: accessibleUserGroupId, title: accessibleUserGroupTitle,
    })),
    allUserGroups,
  );
  const tabId = (tab: EditTab) => `${tabsId}-tab-${tab}`;
  const panelId = (tab: EditTab) => `${tabsId}-panel-${tab}`;
  const panelProps = (tab: EditTab) => isEdit ? {
    id: panelId(tab), role: 'tabpanel', 'aria-labelledby': tabId(tab), hidden: activeTab !== tab,
    className: `min-h-0 flex-1 overflow-y-auto ${DIALOG_SCROLLBAR}`,
  } : {};
  const activateTab = (tab: EditTab) => {
    setActiveTab(tab);
    document.getElementById(tabId(tab))?.focus();
  };

  const navigateTabs = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const direction = i18n.dir() === 'rtl' ? -1 : 1;
    let target: EditTab;
    switch (event.key) {
      case 'ArrowLeft': target = EDIT_TABS[(index - direction + EDIT_TABS.length) % EDIT_TABS.length]; break;
      case 'ArrowRight': target = EDIT_TABS[(index + direction + EDIT_TABS.length) % EDIT_TABS.length]; break;
      case 'Home': target = EDIT_TABS[0]; break;
      case 'End': target = EDIT_TABS[EDIT_TABS.length - 1]; break;
      default: return;
    }
    event.preventDefault();
    activateTab(target);
  };

  const revealInvalidField = (event: FormEvent<HTMLFormElement>) => {
    if (!isEdit || activeTab === 'overview') return;
    const panel = document.getElementById(panelId('overview'));
    if (!(event.target instanceof HTMLInputElement) || !panel?.contains(event.target)) return;
    event.preventDefault();
    setActiveTab('overview');
    requestAnimationFrame(() => panel.querySelector<HTMLInputElement>('input:invalid')?.reportValidity());
  };

  return (
    <>
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={720} overlayClassName="overflow-y-auto"
      contentClassName={isEdit ? 'my-4 flex h-[min(48rem,calc(100dvh-3rem))] flex-col p-4 sm:my-6 sm:p-6' : undefined}
      contentLabel={t(isEdit ? 'userGroups.editTitle' : 'userGroups.addTitle')}>
      <h4 className="mb-4 shrink-0">{isEdit ? t('userGroups.editTitle') : t('userGroups.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={revealInvalidField} className={isEdit ? 'flex min-h-0 flex-1 flex-col' : undefined}>
        <FormContainer className={isEdit ? 'flex min-h-0 flex-1 flex-col' : undefined}>
          {error && (
            <Alert type="danger" className="mb-4 shrink-0">
              {t(`userGroups.errors.${error}`)}
            </Alert>
          )}
          {catalogError && (
            <Alert type="warning" className="mb-4 shrink-0">
              <div className="flex items-center justify-between gap-3" role="status">
                <span>{t('userGroups.accessOptionsLoadError')}</span>
                <Button type="button" size="xs" onClick={() => setCatalogRevision((revision) => revision + 1)}>
                  {t('userGroups.retry')}
                </Button>
              </div>
            </Alert>
          )}

          {isEdit && (
            <div role="tablist" aria-label={t('userGroups.editTitle')}
              className="mb-4 flex shrink-0 flex-wrap gap-1 border-b border-gray-200 dark:border-gray-700">
              {EDIT_TABS.map((tab, index) => (
                <button key={tab} type="button" role="tab" id={tabId(tab)} aria-controls={panelId(tab)}
                  aria-selected={activeTab === tab} tabIndex={activeTab === tab ? 0 : -1}
                  className="rounded-t-md border-b-2 border-transparent px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary aria-selected:border-primary aria-selected:text-primary dark:text-gray-300 dark:hover:bg-gray-700"
                  onClick={() => setActiveTab(tab)} onKeyDown={(event) => navigateTabs(event, index)}>
                  {t(`userGroups.tabs.${tab}`)}
                </button>
              ))}
            </div>
          )}

          <div {...panelProps('overview')}>
            <div className={isEdit ? 'grid gap-x-3 sm:grid-cols-2' : 'grid gap-x-3 sm:grid-cols-3'}>
              <FormItem label={t('userGroups.fields.title')} htmlFor="userGroupTitle">
                <Input id="userGroupTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              {!isEdit && (
                <FormItem label={t('userGroups.fields.accessType')} htmlFor="userGroupAccessType">
                  <select id="userGroupAccessType" className="input" value={accessType}
                    onChange={(event) => setAccessType(Number(event.target.value) as AccessType)}>
                    {ACCESS_TYPES.map((value) => (
                      <option key={value} value={value}>{t(`userGroups.accessTypes.${value}`)}</option>
                    ))}
                  </select>
                </FormItem>
              )}
              <FormItem label={t('userGroups.fields.maxConcurrentSessions')} htmlFor="userGroupMaxSessions">
                <Input
                  id="userGroupMaxSessions"
                  type="number"
                  min={1}
                  value={maxConcurrentSessions}
                  onChange={(event) => setMaxConcurrentSessions(event.target.value)}
                  required
                />
              </FormItem>
            </div>

            <div className="grid gap-x-3 sm:grid-cols-2">
              <FormItem label={t('userGroups.fields.cidrPrefix')} htmlFor="userGroupCidrPrefix">
                <Input
                  id="userGroupCidrPrefix"
                  value={cidrPrefix}
                  onChange={(event) => setCidrPrefix(event.target.value)}
                  placeholder="192.168.1.1"
                />
              </FormItem>
              <FormItem label={t('userGroups.fields.cidrPrefixLength')} htmlFor="userGroupCidrPrefixLength">
                <Input
                  id="userGroupCidrPrefixLength"
                  type="number"
                  min={1}
                  max={32}
                  value={cidrPrefixLength}
                  onChange={(event) => setCidrPrefixLength(event.target.value)}
                />
              </FormItem>
            </div>

            {!isEdit && isAdmin && adminNote}
          </div>

          <div {...panelProps('access')}>
            {isEdit && (
              <fieldset className="mb-4 min-w-0 rounded-lg border border-gray-200 px-3 pb-3 dark:border-gray-700">
                <legend className="px-1 text-sm font-semibold">{t('userGroups.fields.accessType')}</legend>
                <ul className="grid gap-1 pt-1 sm:grid-cols-2">
                  {ACCESS_TYPES.map((value) => (
                    <li key={value}>
                      <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-700">
                        <input type="radio" name={`${tabsId}-access-type`} value={value} checked={value === accessType}
                          onChange={() => setAccessType(value)} className="shrink-0 accent-primary" />
                        {t(`userGroups.accessTypes.${value}`)}
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            )}
            {isEdit && isAdmin && adminNote}
            {!isAdmin && (
              <div className="mb-4 grid gap-4 sm:grid-cols-2">
                {isEdit ? (
                  <LocationTreeSelect locations={locationOptions} selectedIds={locationIds} onChange={setLocationIds} />
                ) : (
                  <AccessOptions id="userGroupLocations" label={t('userGroups.fields.locations')} inline={false}
                    options={locationOptions.map((location) => ({ value: location.id, label: location.title }))}
                    selectedValues={locationIds} onChange={setLocationIds} />
                )}

                <AccessOptions id="userGroupAccesses" label={t('userGroups.fields.accessibleUserGroups')} inline={isEdit}
                  options={groupOptions.filter((group) => group.id !== userGroup?.id).map((group) => ({ value: group.id, label: group.title }))}
                  selectedValues={accessGroupIds} onChange={setAccessGroupIds} />

                {showBuildingsAndPersons && (
                  <>
                    <AccessOptions id="userGroupBuildings" label={t('userGroups.fields.buildings')} inline={isEdit}
                      options={buildings.map((building) => ({ value: building.id, label: building.title }))}
                      selectedValues={buildingIds} onChange={setBuildingIds} />

                    {isEdit ? (
                      <div className="flex flex-wrap items-center gap-3 self-start rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                        <Button type="button" size="sm" icon={<HiOutlineUsers />} disabled={isSubmitting}
                          onClick={() => setPeopleOpen(true)}>
                          {t('userGroups.fields.persons')}
                        </Button>
                        <span className="text-sm text-gray-600 dark:text-gray-300">
                          {t('common.selectedCount', { count: personIds.length })}
                        </span>
                      </div>
                    ) : (
                      <AccessOptions id="userGroupPersons" label={t('userGroups.fields.persons')} inline={false}
                        options={persons.map((person) => ({ value: person.id, label: personLabel(person) }))}
                        selectedValues={personIds} onChange={setPersonIds} />
                    )}
                  </>
                )}

                <AccessOptions id="userGroupContractors" label={t('userGroups.fields.contractors')} inline={isEdit}
                  options={contractors.map((contractor) => ({ value: contractor.id, label: contractor.title }))}
                  selectedValues={contractorIds} onChange={setContractorIds} />
              </div>
            )}
          </div>

          <div {...panelProps('menus')}>
            {isEdit && isAdmin && adminNote}
            {!isAdmin && (
              <FormItem label={t('userGroups.fields.menus')} htmlFor="userGroupMenus"
                className={isEdit ? 'mb-0 grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)]' : undefined}>
                <div id="userGroupMenus"
                  className={`${isEdit ? 'h-full' : 'max-h-72'} overflow-y-auto rounded-lg border border-gray-200 p-2 dark:border-gray-700 ${DIALOG_SCROLLBAR}`}>
                  {MENU_SECTIONS.map(([section, entries]) => (
                    <div key={section} className="mb-3">
                      <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{section}</div>
                      {entries.map((entry) => (
                        <div key={entry.code} className="flex items-center justify-between gap-3 py-1 text-sm">
                          <label htmlFor={`userGroupMenu-${entry.code}`}>{entry.title}</label>
                          <select
                            id={`userGroupMenu-${entry.code}`}
                            className="input w-36 shrink-0"
                            value={menuAccessByCode[entry.code] ?? 0}
                            onChange={(event) =>
                              setMenuAccessByCode((current) => ({
                                ...current,
                                [entry.code]: Number(event.target.value) as MenuAccessType,
                              }))
                            }
                          >
                            {MENU_ACCESS_TYPES.map((value) => (
                              <option key={value} value={value}>
                                {t(`userGroups.menuAccessTypes.${value}`)}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </FormItem>
            )}
          </div>

        </FormContainer>
        <div className={isEdit ? 'mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700' : 'mt-2'}>
          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('userGroups.saving') : t('userGroups.save')}
          </Button>
        </div>
      </form>
    </Dialog>
    {isOpen && peopleOpen && (
      <UserGroupPeopleDialog personIds={personIds} onClose={() => setPeopleOpen(false)} onConfirm={(ids) => {
        setPersonIds(ids);
        setPeopleOpen(false);
      }} />
    )}
    </>
  );
}

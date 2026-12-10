import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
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
import { groupMenuCatalogBySection } from '../data/userGroupMenus';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';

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
type EditTab = (typeof EDIT_TABS)[number];

function personLabel(person: PersonSummary): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.personNumberOnDevice.toString();
}

function mergeOptions(
  assigned: { id: string; title: string }[],
  available: { id: string; title: string }[],
) {
  const options = new Map(assigned.filter(({ title }) => Boolean(title)).map((item) => [item.id, item]));
  for (const item of available) options.set(item.id, item);
  return [...options.values()];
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
      Object.fromEntries(userGroup?.userGroupMenus.map((row) => [row.menuCode, row.accessType]) ?? []),
    );
    setError(null);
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
    load(searchPersonsByFullName('', { itemsPerPage: 500, signal }), setPersons);
    load(listUserGroups(), setAllUserGroups);
    return () => controller.abort();
  }, [isOpen, catalogRevision]);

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
            .filter(([, menuAccessType]) => menuAccessType > 0)
            .map(([menuCode, menuAccessType]) => ({ userGroupId: id, menuCode: Number(menuCode), accessType: menuAccessType })),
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
  const locationOptions = mergeOptions(
    (userGroup?.userGroupLocationsFullInfo ?? []).map(({ locationId, locationTitle }) => ({ id: locationId, title: locationTitle })),
    locations,
  );
  const groupOptions = mergeOptions(
    (userGroup?.userGroupAccessesFullInfo ?? []).map(({ accessibleUserGroupId, accessibleUserGroupTitle }) => ({
      id: accessibleUserGroupId, title: accessibleUserGroupTitle,
    })),
    allUserGroups,
  );
  const selectedLocations = locationOptions.filter((location) => locationIds.includes(location.id));
  const selectedGroups = groupOptions.filter((group) => accessGroupIds.includes(group.id));
  const tabId = (tab: EditTab) => `${tabsId}-tab-${tab}`;
  const panelId = (tab: EditTab) => `${tabsId}-panel-${tab}`;
  const panelProps = (tab: EditTab) => isEdit ? {
    id: panelId(tab), role: 'tabpanel', 'aria-labelledby': tabId(tab), hidden: activeTab !== tab,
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
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={720} overlayClassName="overflow-y-auto"
      contentClassName={isEdit ? 'my-4 min-h-[min(44rem,calc(100dvh-3rem))] sm:my-6' : undefined}
      contentLabel={t(isEdit ? 'userGroups.editTitle' : 'userGroups.addTitle')}>
      <h4 className="mb-4">{isEdit ? t('userGroups.editTitle') : t('userGroups.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={revealInvalidField}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`userGroups.errors.${error}`)}
            </Alert>
          )}
          {catalogError && (
            <Alert type="warning" className="mb-4">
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
              className="mb-5 flex flex-wrap gap-1 border-b border-gray-200 dark:border-gray-700">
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
            <div className="grid gap-x-3 sm:grid-cols-3">
              <FormItem label={t('userGroups.fields.title')} htmlFor="userGroupTitle">
                <Input id="userGroupTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('userGroups.fields.accessType')} htmlFor="userGroupAccessType">
                <select
                  id="userGroupAccessType"
                  className="input"
                  value={accessType}
                  onChange={(event) => setAccessType(Number(event.target.value) as AccessType)}
                >
                  {ACCESS_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {t(`userGroups.accessTypes.${value}`)}
                    </option>
                  ))}
                </select>
              </FormItem>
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

            {isAdmin && adminNote}
            {isEdit && !isAdmin && (
              <>
                <dl className="mb-3 grid gap-4 text-sm sm:grid-cols-2">
                  {[{ label: t('userGroups.fields.locations'), items: selectedLocations, count: locationIds.length },
                    { label: t('userGroups.fields.accessibleUserGroups'), items: selectedGroups, count: accessGroupIds.length }]
                    .map(({ label, items, count }) => (
                      <div key={label} className="flex min-w-0 flex-col rounded-lg border border-gray-200 dark:border-gray-700">
                        <dt className="border-b border-gray-200 px-3 py-2 font-semibold dark:border-gray-700">{label}</dt>
                        <dd className="min-h-32 max-h-[clamp(12rem,38dvh,23rem)] overflow-y-auto break-words px-3 py-2 text-gray-600 dark:text-gray-300">
                          {items.length > 0 ? (
                            <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                              {items.map(({ id, title: name }) => <li key={id} className="py-1.5">{name}</li>)}
                            </ul>
                          ) : count > 0 ? t('common.selectedCount', { count }) : t('userGroups.noAccessSelected')}
                        </dd>
                      </div>
                    ))}
                </dl>
                <Button type="button" size="sm" className="mb-4" onClick={() => activateTab('access')}>
                  {t('userGroups.editAccess')}
                </Button>
              </>
            )}
          </div>

          <div {...panelProps('access')}>
            {isEdit && isAdmin && adminNote}
            {!isAdmin && (
              <div className="grid gap-x-4 sm:grid-cols-2">
                <FormItem label={t('userGroups.fields.locations')} htmlFor="userGroupLocations">
                  <MultiSelectDropdown
                    id="userGroupLocations"
                    options={locationOptions.map((location) => ({ value: location.id, label: location.title }))}
                    selectedValues={locationIds}
                    onChange={setLocationIds}
                  />
                </FormItem>

                <FormItem label={t('userGroups.fields.accessibleUserGroups')} htmlFor="userGroupAccesses">
                  <MultiSelectDropdown
                    id="userGroupAccesses"
                    options={groupOptions.filter((group) => group.id !== userGroup?.id).map((group) => ({ value: group.id, label: group.title }))}
                    selectedValues={accessGroupIds}
                    onChange={setAccessGroupIds}
                  />
                </FormItem>
              </div>
            )}

            {showBuildingsAndPersons && (
              <div className="grid gap-x-4 sm:grid-cols-2">
                <FormItem label={t('userGroups.fields.buildings')} htmlFor="userGroupBuildings">
                  <MultiSelectDropdown
                    id="userGroupBuildings"
                    options={buildings.map((building) => ({ value: building.id, label: building.title }))}
                    selectedValues={buildingIds}
                    onChange={setBuildingIds}
                  />
                </FormItem>

                <FormItem label={t('userGroups.fields.persons')} htmlFor="userGroupPersons">
                  <MultiSelectDropdown
                    id="userGroupPersons"
                    options={persons.map((person) => ({ value: person.id, label: personLabel(person) }))}
                    selectedValues={personIds}
                    onChange={setPersonIds}
                  />
                </FormItem>
              </div>
            )}

            {!isAdmin && (
              <FormItem label={t('userGroups.fields.contractors')} htmlFor="userGroupContractors">
                <MultiSelectDropdown
                  id="userGroupContractors"
                  options={contractors.map((contractor) => ({ value: contractor.id, label: contractor.title }))}
                  selectedValues={contractorIds}
                  onChange={setContractorIds}
                />
              </FormItem>
            )}
          </div>

          <div {...panelProps('menus')}>
            {isEdit && isAdmin && adminNote}
            {!isAdmin && (
              <FormItem label={t('userGroups.fields.menus')} htmlFor="userGroupMenus">
                <div id="userGroupMenus" className="max-h-72 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700 p-2">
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

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-2">
            {isSubmitting ? t('userGroups.saving') : t('userGroups.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}

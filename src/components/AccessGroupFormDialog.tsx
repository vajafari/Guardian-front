import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { getFirstUnusedAccessGroupNumber, saveAccessGroup } from '../api/guardianControllerAccessGroupService';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import { getAllCalendars } from '../api/calendarService';
import { AccessGroupError, type AccessGroupErrorCode, type AccessGroupFullInfo } from '../types/guardianControllerAccessGroup';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import type { CalendarListItem } from '../types/calendar';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { ElevatorFloorChecklist } from './ElevatorFloorChecklist';
import { PersonPickerField } from './PersonPickerField';
import { useFormTabs } from '../hooks/useFormTabs';
import { useLevelElevators } from '../hooks/useLevelElevators';
import { toElevatorFloorGroups } from '../utils/elevatorFloorGroups';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';
import { CheckTile, FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';

type AccessGroupTab = 'identity' | 'rules' | 'elevatorFloors' | 'members';
const ACCESS_GROUP_TABS: readonly AccessGroupTab[] = ['identity', 'rules', 'members'];
/** The floors of the members are asked only when one of the levels has an elevator door. */
const TABS_WITH_ELEVATOR_FLOORS: readonly AccessGroupTab[] = ['identity', 'rules', 'elevatorFloors', 'members'];
const ERROR_TABS: Partial<Record<AccessGroupErrorCode, AccessGroupTab>> = {
  'title-invalid': 'identity',
  'number-invalid': 'identity',
  'number-duplicate': 'identity',
  'details-required': 'rules',
  'access-level-invalid': 'rules',
  'calendar-invalid': 'rules',
  'elevator-floor-not-found': 'elevatorFloors',
  'person-invalid': 'members',
};

interface AccessGroupFormDialogProps {
  isOpen: boolean;
  accessGroup: AccessGroupFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

interface AccessDataRow {
  rowId: string;
  accessLevelId: string;
  calendarId: string;
}

function createEmptyAccessDataRow(): AccessDataRow {
  return { rowId: crypto.randomUUID(), accessLevelId: '', calendarId: '' };
}

export function AccessGroupFormDialog({ isOpen, accessGroup, onClose, onSaved }: AccessGroupFormDialogProps) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const [accessGroupNumber, setAccessGroupNumber] = useState('');
  const [title, setTitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [accessDataRows, setAccessDataRows] = useState<AccessDataRow[]>([createEmptyAccessDataRow()]);
  const [personIds, setPersonIds] = useState<string[]>([]);
  // Every floor the group has, also of the elevators that are not on the screen: those stay as they are.
  const [floorIds, setFloorIds] = useState<string[]>([]);

  const [accessLevels, setAccessLevels] = useState<AccessLevelListItem[]>([]);
  const [calendars, setCalendars] = useState<CalendarListItem[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<AccessGroupErrorCode | null>(null);

  const isEdit = accessGroup !== null;

  const levelElevators = useLevelElevators(isOpen, accessDataRows.map((row) => row.accessLevelId).filter(Boolean));
  const { elevators } = levelElevators;
  const tabs = useFormTabs(titleId, elevators.length > 0 ? TABS_WITH_ELEVATOR_FLOORS : ACCESS_GROUP_TABS);
  const floorGroups = useMemo(() => toElevatorFloorGroups(elevators, []), [elevators]);
  const shownFloorIds = new Set(floorGroups.flatMap((group) => group.floors.map((floor) => floor.id)));
  const elevatorNames = (groups: readonly { elevatorTitle: string }[]) =>
    groups.map((group) => `«${group.elevatorTitle}»`).join(i18n.dir() === 'rtl' ? '، ' : ', ');
  const elevatorsWithoutFloor = floorGroups.filter((group) => !group.floors.some((floor) => floorIds.includes(floor.id)));

  const reset = () => {
    tabs.setActiveTab('identity');
    setAccessGroupNumber(accessGroup ? String(accessGroup.accessGroupNumber) : '');
    setTitle(accessGroup?.title ?? '');
    setIsActive(accessGroup?.isActive ?? true);
    setAccessDataRows(
      accessGroup && accessGroup.accessGroupAccessDataFullInfo.length > 0
        ? accessGroup.accessGroupAccessDataFullInfo.map((row) => ({ rowId: crypto.randomUUID(), accessLevelId: row.accessLevelId, calendarId: row.calendarId }))
        : [createEmptyAccessDataRow()],
    );
    setPersonIds(accessGroup ? accessGroup.accessGroupPersonsFullInfo.map((row) => row.personId) : []);
    setFloorIds(accessGroup ? accessGroup.accessGroupElevatorFloorsFullInfo.map((row) => row.elevatorFloorId) : []);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([getAllAccessLevels(), getAllCalendars()]).then(([accessLevelsResult, calendarsResult]) => {
        setAccessLevels(accessLevelsResult);
        setCalendars(calendarsResult);
      });
      if (!accessGroup) {
        getFirstUnusedAccessGroupNumber()
          .then((n) => setAccessGroupNumber(String(n)))
          .catch(() => {
            // Non-critical — the field stays empty and editable if this fails.
          });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, accessGroup]);

  const updateAccessDataRow = (rowId: string, patch: Partial<AccessDataRow>) => {
    setAccessDataRows((rows) => rows.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)));
  };
  const addAccessDataRow = () => setAccessDataRows((rows) => [...rows, createEmptyAccessDataRow()]);
  const removeAccessDataRow = (rowId: string) => setAccessDataRows((rows) => rows.filter((row) => row.rowId !== rowId));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveAccessGroup(
        {
          id: accessGroup?.id ?? crypto.randomUUID(),
          accessGroupNumber: Number(accessGroupNumber),
          title,
          isActive,
          accessGroupAccessData: accessDataRows
            .filter((row) => row.accessLevelId && row.calendarId)
            .map((row) => ({ accessLevelId: row.accessLevelId, calendarId: row.calendarId })),
          accessGroupPersons: personIds.map((personId) => ({ personId })),
          // A level that was taken out takes the floors of its elevator along.
          accessGroupElevatorFloors: floorIds.filter((id) => !levelElevators.leftFloorIds.includes(id)).map((elevatorFloorId) => ({ elevatorFloorId })),
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof AccessGroupError ? err.code : 'unknown';
      setError(code);
      const tab = ERROR_TABS[code];
      if (tab) tabs.setActiveTab(tab);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={860} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(35rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{isEdit ? withObjectName(t('accessGroups.editTitle'), accessGroup?.title) : t('accessGroups.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col [&>[role=tablist]]:flex-wrap">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`accessGroups.tabs.${tab}`)} />
        <FormContainer size="sm" className="flex min-h-0 flex-1 flex-col">
          {error && (
            <Alert type="danger" className="mb-3 shrink-0">
              {t(`accessGroups.errors.${error}`)}
            </Alert>
          )}

          <FormTabPanel state={tabs} tab="identity">
            <FormSection title={t('accessGroups.identitySection')}>
              <FormItem label={t('accessGroups.fields.title')} htmlFor="accessGroupTitle" className="@sm:col-span-2" asterisk>
                <Input id="accessGroupTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('accessGroups.fields.accessGroupNumber')} htmlFor="accessGroupNumber" asterisk>
                <Input
                  id="accessGroupNumber"
                  type="number"
                  value={accessGroupNumber}
                  onChange={(event) => setAccessGroupNumber(event.target.value)}
                  disabled={isEdit}
                  required
                />
              </FormItem>
              <CheckTile checked={isActive} onChange={setIsActive}>{t('accessGroups.fields.isActive')}</CheckTile>
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="rules">
            <FormSection title={t('accessGroups.fields.accessData')}>
              <div className="min-w-0 overflow-x-auto @sm:col-span-2">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                      <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('accessGroups.fields.accessLevel')}</th>
                      <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('accessGroups.fields.calendar')}</th>
                      <th className="py-2 px-2 w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {accessDataRows.map((row) => (
                      <tr key={row.rowId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                        <td className="py-1 px-2">
                          <SearchableSelect
                            aria-label={t('accessGroups.fields.accessLevel')}
                            value={row.accessLevelId}
                            onChange={(value) => updateAccessDataRow(row.rowId, { accessLevelId: value })}
                            required
                          >
                            <option value="">—</option>
                            {accessLevels.map((level) => (
                              <option key={level.id} value={level.id}>
                                {level.title}
                              </option>
                            ))}
                          </SearchableSelect>
                        </td>
                        <td className="py-1 px-2">
                          <SearchableSelect
                            aria-label={t('accessGroups.fields.calendar')}
                            value={row.calendarId}
                            onChange={(value) => updateAccessDataRow(row.rowId, { calendarId: value })}
                            required
                          >
                            <option value="">—</option>
                            {calendars.map((calendar) => (
                              <option key={calendar.id} value={calendar.id}>
                                {calendar.title}
                              </option>
                            ))}
                          </SearchableSelect>
                        </td>
                        <td className="py-1 px-2">
                          <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                            aria-label={t('common.delete')} onClick={() => removeAccessDataRow(row.rowId)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button type="button" size="sm" className="justify-self-start" onClick={addAccessDataRow}>
                {t('accessGroups.addRow')}
              </Button>
              {elevators.length > 0 && (
                <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">
                  {t('accessGroups.elevatorFloors.rulesNote', { elevators: elevatorNames(floorGroups), tab: t('accessGroups.tabs.elevatorFloors') })}
                </p>
              )}
              {levelElevators.failed && (
                <Alert type="warning" showIcon className="@sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{t('accessGroups.elevatorFloors.loadError')}</span>
                    <Button type="button" size="xs" onClick={levelElevators.retry}>{t('elevators.retry')}</Button>
                  </div>
                </Alert>
              )}
            </FormSection>
          </FormTabPanel>

          {elevators.length > 0 && (
            <FormTabPanel state={tabs} tab="elevatorFloors" busy={levelElevators.isReading}>
              <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('accessGroups.elevatorFloors.hint')}</p>
              <ElevatorFloorChecklist
                id="accessGroupElevatorFloors"
                label={t('accessGroups.elevatorFloors.label')}
                groups={floorGroups}
                selectedIds={floorIds.filter((id) => shownFloorIds.has(id))}
                onChange={(ids) => setFloorIds([...floorIds.filter((id) => !shownFloorIds.has(id)), ...ids])}
                emptyText={t('elevators.floors.empty')}
                notice={elevatorsWithoutFloor.length > 0
                  ? t('accessGroups.elevatorFloors.noFloor', { elevators: elevatorNames(elevatorsWithoutFloor) }) : null}
              />
            </FormTabPanel>
          )}

          <FormTabPanel state={tabs} tab="members">
            <FormSection title={t('accessGroups.fields.persons')}>
              <FormItem label={t('accessGroups.choosePersons')} htmlFor="accessGroupPersons" className="col-span-full min-w-0">
                <PersonPickerField
                  id="accessGroupPersons"
                  mode="multiple"
                  title={t('accessGroups.fields.persons')}
                  profileKey="access-group-people"
                  value={personIds}
                  onChange={setPersonIds}
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('accessGroups.personsHint')}</p>
              </FormItem>
            </FormSection>
          </FormTabPanel>

          <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
            <Button variant="solid" block type="submit" loading={isSubmitting || levelElevators.isReading}>
              {isSubmitting ? t('accessGroups.saving') : t('accessGroups.save')}
            </Button>
          </div>
        </FormContainer>
      </form>
    </Dialog>
  );
}

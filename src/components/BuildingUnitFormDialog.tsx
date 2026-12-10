import { useEffect, useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { addBuildingUnit, updateBuildingUnit } from '../api/buildingUnitService';
import { listLocations } from '../api/locationService';
import { BuildingUnitError, type BuildingUnit, type BuildingUnitErrorCode, type UnitType } from '../types/buildingUnit';
import type { Location } from '../types/location';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { LocationTreeSelect } from './LocationTreeSelect';

interface BuildingUnitFormDialogProps {
  isOpen: boolean;
  buildingFloorId: string;
  unit: BuildingUnit | null;
  onClose: () => void;
  onSaved: () => void;
}

const UNIT_TYPE_OPTIONS: UnitType[] = [1, 2, 3, 4, 5];
const UNIT_TABS = ['details', 'access'] as const;
type UnitTab = (typeof UNIT_TABS)[number];

function UnitFormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 rounded-xl border border-gray-200 px-4 pb-4 dark:border-gray-700">
      <legend className="px-2 text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</legend>
      <div className="grid gap-x-5 gap-y-3 pt-2 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
        {children}
      </div>
    </fieldset>
  );
}

export function BuildingUnitFormDialog({ isOpen, buildingFloorId, unit, onClose, onSaved }: BuildingUnitFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [activeTab, setActiveTab] = useState<UnitTab>('details');
  const [title, setTitle] = useState('');
  const [unitType, setUnitType] = useState<UnitType>(1);
  const [description, setDescription] = useState('');
  const [telephoneNumbers, setTelephoneNumbers] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [isEmpty, setIsEmpty] = useState(false);
  const [buildingArea, setBuildingArea] = useState('');
  const [residancePersons, setResidancePersons] = useState('0');
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<BuildingUnitErrorCode | null>(null);

  const isEdit = unit !== null;

  const reset = () => {
    setActiveTab('details');
    setTitle(unit ? String(unit.title) : '');
    setUnitType(unit?.unitType ?? 1);
    setDescription(unit?.description ?? '');
    setTelephoneNumbers(unit?.telephoneNumbers ?? '');
    setPostalCode(unit?.postalCode ?? '');
    setIsEmpty(unit?.isEmpty ?? false);
    setBuildingArea(unit ? String(unit.buildingArea) : '');
    setResidancePersons(unit ? String(unit.residancePersons) : '0');
    setLocationIds(unit?.buildingUnitLocations.map((location) => location.locationId) ?? []);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      listLocations().then(setLocations);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, unit]);

  const tabId = (tab: UnitTab) => `${titleId}-tab-${tab}`;
  const panelId = (tab: UnitTab) => `${titleId}-panel-${tab}`;

  const navigateTabs = (event: KeyboardEvent<HTMLButtonElement>, tab: UnitTab) => {
    let target: UnitTab;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        target = tab === 'details' ? 'access' : 'details';
        break;
      case 'Home':
        target = 'details';
        break;
      case 'End':
        target = 'access';
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveTab(target);
    document.getElementById(tabId(target))?.focus();
  };

  const revealInvalidField = (event: FormEvent<HTMLFormElement>) => {
    if (activeTab !== 'access' || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    setActiveTab('details');
    requestAnimationFrame(() => {
      document.getElementById(panelId('details'))?.querySelector<HTMLInputElement>('input:invalid')?.reportValidity();
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const id = unit?.id ?? crypto.randomUUID();
    const payload = {
      id,
      buildingFloorId,
      title: Number(title),
      description: description || null,
      telephoneNumbers: telephoneNumbers || null,
      postalCode: postalCode || null,
      isEmpty,
      unitType,
      buildingArea: Number(buildingArea),
      residancePersons: Number(residancePersons),
      buildingUnitLocations: locationIds.map((locationId) => ({ buildingUnitId: id, locationId })),
    };

    try {
      if (isEdit) {
        await updateBuildingUnit(payload);
      } else {
        await addBuildingUnit(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof BuildingUnitError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      onRequestClose={onClose}
      width={640}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex h-[min(44rem,calc(100dvh-2rem))] flex-col sm:my-6 sm:h-[min(44rem,calc(100dvh-3rem))]"
    >
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">
        {isEdit ? t('buildingUnits.editTitle') : t('buildingUnits.addTitle')}
      </h4>

      <form onSubmit={handleSubmit} onInvalid={revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <div role="tablist" aria-labelledby={titleId}
          className="mb-4 flex shrink-0 gap-1 border-b border-gray-200 dark:border-gray-700">
          {UNIT_TABS.map((tab) => (
            <button key={tab} type="button" role="tab" id={tabId(tab)} aria-controls={panelId(tab)}
              aria-selected={activeTab === tab} tabIndex={activeTab === tab ? 0 : -1}
              className="rounded-t-md border-b-2 border-transparent px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary aria-selected:border-primary aria-selected:text-primary dark:text-gray-300 dark:hover:bg-gray-700"
              onClick={() => setActiveTab(tab)} onKeyDown={(event) => navigateTabs(event, tab)}>
              {t(`buildingUnits.formSections.${tab}`)}
            </button>
          ))}
        </div>

        <div id={panelId('details')} role="tabpanel" aria-labelledby={tabId('details')}
          hidden={activeTab !== 'details'} className="min-h-0 flex-1 overflow-y-auto pe-1">
          <FormContainer className="@container space-y-4">
            <UnitFormSection title={t('buildingUnits.formSections.details')}>
              <FormItem label={t('buildingUnits.fields.title')} htmlFor="unitTitle" asterisk>
                <Input id="unitTitle" type="number" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('buildingUnits.fields.unitType')} htmlFor="unitType">
                <select
                  id="unitType"
                  className="input"
                  value={unitType}
                  onChange={(event) => setUnitType(Number(event.target.value) as UnitType)}
                >
                  {UNIT_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`buildingUnits.unitTypes.${value}`)}
                    </option>
                  ))}
                </select>
              </FormItem>
              <FormItem label={t('buildingUnits.fields.buildingArea')} htmlFor="unitBuildingArea" asterisk>
                <Input
                  id="unitBuildingArea"
                  type="number"
                  step="0.01"
                  value={buildingArea}
                  onChange={(event) => setBuildingArea(event.target.value)}
                  required
                />
              </FormItem>
              <FormItem label={t('buildingUnits.fields.residancePersons')} htmlFor="unitResidancePersons">
                <Input
                  id="unitResidancePersons"
                  type="number"
                  value={residancePersons}
                  onChange={(event) => setResidancePersons(event.target.value)}
                />
              </FormItem>
              <label className="flex select-none items-center gap-2 text-sm text-gray-600 dark:text-gray-300 @sm:col-span-2">
                <input
                  type="checkbox"
                  checked={isEmpty}
                  onChange={(event) => setIsEmpty(event.target.checked)}
                  className="accent-primary"
                />
                {t('buildingUnits.fields.isEmpty')}
              </label>
              <FormItem label={t('buildingUnits.fields.description')} htmlFor="unitDescription" className="@sm:col-span-2">
                <Input
                  id="unitDescription"
                  textArea
                  rows={2}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </FormItem>
            </UnitFormSection>

            <UnitFormSection title={t('buildingUnits.formSections.contact')}>
              <FormItem label={t('buildingUnits.fields.telephoneNumbers')} htmlFor="unitTelephoneNumbers">
                <Input
                  id="unitTelephoneNumbers"
                  value={telephoneNumbers}
                  onChange={(event) => setTelephoneNumbers(event.target.value)}
                />
              </FormItem>
              <FormItem label={t('buildingUnits.fields.postalCode')} htmlFor="unitPostalCode">
                <Input id="unitPostalCode" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} />
              </FormItem>
            </UnitFormSection>
          </FormContainer>
        </div>

        <div id={panelId('access')} role="tabpanel" aria-labelledby={tabId('access')}
          hidden={activeTab !== 'access'} className="min-h-0 flex-1 overflow-y-auto pe-1">
          <LocationTreeSelect
            id="unitLocations"
            label={t('buildingUnits.fields.locations')}
            locations={locations}
            selectedIds={locationIds}
            onChange={setLocationIds}
          />
        </div>

        <div className="mt-4 shrink-0 border-t border-gray-200 pt-4 dark:border-gray-700">
          {error && (
            <Alert type="danger" className="mb-3">
              {t(`buildingUnits.errors.${error}`)}
            </Alert>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>
              {t(isSubmitting ? 'buildingUnits.saving' : 'buildingUnits.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

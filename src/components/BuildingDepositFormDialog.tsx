import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addBuildingDeposit, updateBuildingDeposit } from '../api/buildingDepositService';
import { searchAccountingEntities, searchAccountingEntityBuildings } from '../api/finReferenceDataService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { BuildingDepositError, type BuildingDepositErrorCode, type BuildingDepositFullInfo, type BuildingDepositKind } from '../types/buildingDeposit';
import type { FinAccountingEntity, FinAccountingEntityBuilding } from '../types/finReferenceData';
import type { BuildingUnit } from '../types/buildingUnit';
import type { BuildingSpace } from '../types/buildingSpace';
import { PartyPickerField } from './PartyPickerField';
import { Button, FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection, FormSectionColumn, FormSectionColumns } from './FormSection';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

const DEPOSIT_KINDS: BuildingDepositKind[] = [1, 2, 3, 9];

type TargetMode = 'none' | 'unit' | 'space';

interface BuildingDepositFormDialogProps {
  isOpen: boolean;
  buildingDeposit: BuildingDepositFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

export function BuildingDepositFormDialog({ isOpen, buildingDeposit, onClose, onSaved }: BuildingDepositFormDialogProps) {
  const { t } = useTranslation();
  const isEdit = buildingDeposit !== null;

  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [partyId, setPartyId] = useState('');
  const [isChangingParty, setIsChangingParty] = useState(true);
  const [isChangingTarget, setIsChangingTarget] = useState(true);
  const [buildingId, setBuildingId] = useState('');
  const [targetMode, setTargetMode] = useState<TargetMode>('none');
  const [buildingUnitId, setBuildingUnitId] = useState('');
  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [depositKind, setDepositKind] = useState<BuildingDepositKind>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [buildings, setBuildings] = useState<FinAccountingEntityBuilding[]>([]);
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<BuildingDepositErrorCode | null>(null);

  const reset = () => {
    setAccountingEntityId(buildingDeposit?.accountingEntityId ?? '');
    setPartyId(buildingDeposit?.partyId ?? '');
    setIsChangingParty(!buildingDeposit);
    setIsChangingTarget(!buildingDeposit);
    setBuildingId('');
    setTargetMode('none');
    setBuildingUnitId(buildingDeposit?.buildingUnitId ?? '');
    setBuildingSpaceId(buildingDeposit?.buildingSpaceId ?? '');
    setDepositKind(buildingDeposit?.depositKind ?? 1);
    setTitle(buildingDeposit?.title ?? '');
    setDescription(buildingDeposit?.description ?? '');
    setBuildings([]);
    setUnits([]);
    setSpaces([]);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      searchAccountingEntities().then(setAccountingEntities);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, buildingDeposit]);

  useEffect(() => {
    setBuildings([]);
    if (accountingEntityId) {
      searchAccountingEntityBuildings(accountingEntityId).then(setBuildings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId]);

  const handleBuildingChange = (newBuildingId: string) => {
    setBuildingId(newBuildingId);
    setBuildingUnitId('');
    setBuildingSpaceId('');
    setUnits([]);
    setSpaces([]);
    if (!newBuildingId) {
      setTargetMode('none');
      return;
    }
    setTargetMode('unit');
    Promise.all([searchBuildingUnitsByBuilding(newBuildingId), searchBuildingSpaces({ buildingIds: [newBuildingId] })]).then(
      ([unitsResult, spacesResult]) => {
        setUnits(unitsResult);
        setSpaces(spacesResult);
      },
    );
  };

  const handleTargetModeChange = (newMode: TargetMode) => {
    setTargetMode(newMode);
    setBuildingUnitId('');
    setBuildingSpaceId('');
  };

  const existingTargetLabel = buildingDeposit?.buildingUnitTitle ?? buildingDeposit?.buildingSpaceTitle ?? t('buildingDeposits.noTarget');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: buildingDeposit?.id,
      accountingEntityId,
      partyId,
      buildingUnitId: targetMode === 'unit' ? buildingUnitId || null : isChangingTarget ? null : buildingDeposit?.buildingUnitId ?? null,
      buildingSpaceId: targetMode === 'space' ? buildingSpaceId || null : isChangingTarget ? null : buildingDeposit?.buildingSpaceId ?? null,
      depositKind,
      title: title.trim(),
      description: description.trim() || null,
    };

    try {
      if (isEdit) {
        await updateBuildingDeposit(payload);
      } else {
        await addBuildingDeposit(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof BuildingDepositError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={1000}
      title={isEdit ? withObjectName(t('buildingDeposits.editTitle'), buildingDeposit?.title) : t('buildingDeposits.addTitle')}
      onSubmit={handleSubmit} error={error ? t(`buildingDeposits.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('buildingDeposits.saving') : t('buildingDeposits.save')} isSubmitting={isSubmitting}>
      <FormSectionColumns>
        <FormSectionColumn>
          <FormSection title={t('buildingDeposits.formSections.identity')}>
            <FormItem label={t('buildingDeposits.fields.accountingEntity')} htmlFor="buildingDepositAccountingEntity">
              {isEdit ? (
                <Input id="buildingDepositAccountingEntity" value={buildingDeposit?.accountingEntityTitle ?? ''} disabled />
              ) : (
                <SearchableSelect
                  id="buildingDepositAccountingEntity"
                  value={accountingEntityId}
                  onChange={(value) => setAccountingEntityId(value)}
                  required
                >
                  <option value="">—</option>
                  {accountingEntities.map((entity) => (
                    <option key={entity.id} value={entity.id}>
                      {entity.title}
                    </option>
                  ))}
                </SearchableSelect>
              )}
            </FormItem>
            <FormItem label={t('buildingDeposits.fields.depositKind')} htmlFor="buildingDepositKind">
              <SearchableSelect
                id="buildingDepositKind"
                value={depositKind}
                onChange={(nextValue) => setDepositKind(Number(nextValue) as BuildingDepositKind)}
                required
              >
                {DEPOSIT_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`buildingDeposits.depositKinds.${kind}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('buildingDeposits.fields.title')} htmlFor="buildingDepositTitle" className="@sm:col-span-2">
              <Input id="buildingDepositTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>

            {isChangingParty ? (
              <PartyPickerField isOpen={isOpen} onResolved={setPartyId} className="@sm:col-span-2" />
            ) : (
              <FormItem label={t('buildingDeposits.fields.party')} htmlFor="buildingDepositPartyDisplay" className="@sm:col-span-2">
                <div className="flex items-center gap-3">
                  <Input id="buildingDepositPartyDisplay" value={buildingDeposit?.partyDisplayName ?? ''} disabled />
                  <Button type="button" size="sm" onClick={() => setIsChangingParty(true)}>
                    {t('buildingDeposits.changeParty')}
                  </Button>
                </div>
              </FormItem>
            )}

            <FormItem label={t('buildingDeposits.fields.description')} htmlFor="buildingDepositDescription" className="@sm:col-span-2">
              <Input id="buildingDepositDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
            </FormItem>
          </FormSection>
        </FormSectionColumn>

        <FormSectionColumn>
          <FormSection title={t('buildingDeposits.formSections.target')}>
            {isChangingTarget ? (
              <>
                <FormItem label={t('buildingDeposits.fields.building')} htmlFor="buildingDepositBuilding">
                  <SearchableSelect
                    id="buildingDepositBuilding"
                    value={buildingId}
                    onChange={(value) => handleBuildingChange(value)}
                    disabled={!accountingEntityId}
                  >
                    <option value="">—</option>
                    {buildings.map((building) => (
                      <option key={building.buildingId} value={building.buildingId}>
                        {building.buildingTitle}
                      </option>
                    ))}
                  </SearchableSelect>
                </FormItem>

                {buildingId && (
                  <>
                    <FormItem label={t('buildingDeposits.fields.targetType')} htmlFor="buildingDepositTargetType">
                      <div className="flex items-center gap-4 h-full">
                        <label className="flex items-center gap-2 text-sm">
                          <input type="radio" name="buildingDepositTargetType" checked={targetMode === 'unit'} onChange={() => handleTargetModeChange('unit')} />
                          {t('buildingDeposits.targetTypes.unit')}
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                          <input type="radio" name="buildingDepositTargetType" checked={targetMode === 'space'} onChange={() => handleTargetModeChange('space')} />
                          {t('buildingDeposits.targetTypes.space')}
                        </label>
                      </div>
                    </FormItem>
                    {targetMode === 'unit' ? (
                      <FormItem label={t('buildingDeposits.fields.buildingUnit')} htmlFor="buildingDepositUnit" className="@sm:col-span-2">
                        <SearchableSelect
                          id="buildingDepositUnit"
                          value={buildingUnitId}
                          onChange={(value) => setBuildingUnitId(value)}
                        >
                          <option value="">—</option>
                          {units.map((unit) => (
                            <option key={unit.id} value={unit.id}>
                              {unit.title}
                            </option>
                          ))}
                        </SearchableSelect>
                      </FormItem>
                    ) : (
                      <FormItem label={t('buildingDeposits.fields.buildingSpace')} htmlFor="buildingDepositSpace" className="@sm:col-span-2">
                        <SearchableSelect
                          id="buildingDepositSpace"
                          value={buildingSpaceId}
                          onChange={(value) => setBuildingSpaceId(value)}
                        >
                          <option value="">—</option>
                          {spaces.map((space) => (
                            <option key={space.id} value={space.id}>
                              {space.spaceNumber}
                            </option>
                          ))}
                        </SearchableSelect>
                      </FormItem>
                    )}
                  </>
                )}
              </>
            ) : (
              <FormItem label={t('buildingDeposits.fields.target')} htmlFor="buildingDepositTargetDisplay" className="@sm:col-span-2">
                <div className="flex items-center gap-3">
                  <Input id="buildingDepositTargetDisplay" value={existingTargetLabel} disabled />
                  <Button type="button" size="sm" onClick={() => setIsChangingTarget(true)}>
                    {t('buildingDeposits.changeTarget')}
                  </Button>
                </div>
              </FormItem>
            )}
          </FormSection>
        </FormSectionColumn>
      </FormSectionColumns>
    </FormDialogFrame>
  );
}

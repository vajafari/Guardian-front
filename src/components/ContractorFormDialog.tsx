import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addContractor, updateContractor } from '../api/contractorService';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useFormTabs } from '../hooks/useFormTabs';
import {
  CONTACTOR_TYPE_OPTIONS, ContractorError,
  type ContactorType, type Contractor, type ContractorErrorCode, type ContractorPayload,
} from '../types/contractor';
import { apiValueToIsoDate } from '../utils/dateTime';
import { withObjectName } from '../utils/objectTitle';
import { ContractorContractsTab } from './ContractorContractsTab';
import { ContractorPersonsTab } from './ContractorPersonsTab';
import { DateInput } from './DateInput';
import { FormTabList, FormTabPanel } from './FormTabs';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { FormSection } from './FormSection';
import { SearchableSelect } from './SearchableSelect';

interface ContractorFormDialogProps {
  isOpen: boolean;
  contractor: Contractor | null;
  onClose: () => void;
  /** The contractor's own details were saved. */
  onSaved: () => void;
  /** Contracts or people of the contractor changed in a tab (saved at once): lists that show their counts can be read again. */
  onRelatedChanged?: () => void;
}

type ContractorTab = 'details' | 'contracts' | 'persons';
const TABS_WITH_PEOPLE: readonly ContractorTab[] = ['details', 'contracts', 'persons'];
const TABS_WITHOUT_PEOPLE: readonly ContractorTab[] = ['details', 'contracts'];
const CHECK_TILE_CLASS = 'flex h-10 w-full cursor-pointer select-none items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200';

/**
 * Add / edit form of a contractor with three tabs: its details, its contracts (a grid with add / edit / delete) and its people
 * (everyone under one of its contracts, with the contract of each; people are added here). The contracts and people are saved
 * at once and need a saved contractor, so a new contractor stays open after the first save, as an edit form, to go on with them.
 * The people tab is only for users who may open the persons page (it reads and saves people).
 */
export function ContractorFormDialog({ isOpen, contractor, onClose, onSaved, onRelatedChanged }: ContractorFormDialogProps) {
  const { t } = useTranslation();
  const { canAccess, canEdit } = useMenuAccess();
  const canEditContractors = canEdit(menuCodesForPath('/contractors'));
  const canSeePeople = canAccess(menuCodesForPath('/persons'));
  const canEditPeople = canEditContractors && canEdit(menuCodesForPath('/persons'));
  const titleId = useId();
  const formId = `${titleId}-form`;
  const tabs = useFormTabs<ContractorTab>(titleId, canSeePeople ? TABS_WITH_PEOPLE : TABS_WITHOUT_PEOPLE);
  const [title, setTitle] = useState('');
  const [contactorType, setContactorType] = useState<ContactorType>(1);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [address, setAddress] = useState('');
  const [subjectOfActivity, setSubjectOfActivity] = useState('');
  const [economicCode, setEconomicCode] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ContractorErrorCode | null>(null);
  // A new contractor that was saved here: the form goes on as its edit form.
  const [created, setCreated] = useState<Contractor | null>(null);
  // The contract tab and the people tab read each other's changes: the contract choice, and the people counts of the contracts.
  const [contractsRevision, setContractsRevision] = useState(0);
  const [peopleRevision, setPeopleRevision] = useState(0);

  const current = contractor ?? created;
  const isEdit = current !== null;

  const reset = () => {
    tabs.setActiveTab('details');
    setTitle(contractor?.title ?? '');
    setContactorType(contractor?.contactorType ?? 1);
    setPhoneNumber(contractor?.phoneNumber ?? '');
    setAddress(contractor?.address ?? '');
    setSubjectOfActivity(contractor?.subjectOfActivity ?? '');
    setEconomicCode(contractor?.economicCode ?? '');
    setStartDate(apiValueToIsoDate(contractor?.startDate));
    setEndDate(apiValueToIsoDate(contractor?.endDate));
    setDescription(contractor?.description ?? '');
    setIsActive(contractor?.isActive ?? true);
    setError(null);
    setCreated(null);
    setContractsRevision(0);
    setPeopleRevision(0);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, contractor]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);

    const payload: ContractorPayload = {
      id: current?.id ?? crypto.randomUUID(),
      title: title.trim(),
      startDate: startDate || null,
      endDate: endDate || null,
      isActive,
      contactorType,
      subjectOfActivity: subjectOfActivity || null,
      phoneNumber: phoneNumber || null,
      address: address || null,
      description: description || null,
      economicCode: economicCode || null,
      contracts: [],
    };

    try {
      if (current) {
        await updateContractor(payload);
        onSaved();
        onClose();
      } else {
        const saved = await addContractor(payload);
        onSaved();
        if (saved) {
          setCreated(saved);
        } else {
          // Saved, but its id could not be read back: the form cannot go on with it.
          onClose();
        }
      }
    } catch (err) {
      setError(err instanceof ContractorError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isOnDetails = tabs.activeTab === 'details';

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={1120}
      aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(50rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">
        {isEdit ? withObjectName(t('contractors.editTitle'), current?.title) : t('contractors.addTitle')}
      </h4>

      <div className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`contractors.formTabs.${tab}`)} />

        <div className="@container flex min-h-0 flex-1 flex-col">
          <FormTabPanel state={tabs} tab="details">
            <FormContainer size="sm" className="[&_.form-label]:mb-1 [&_fieldset>div]:gap-y-3">
              {/* Two columns that fit a laptop screen without scrolling: who the contractor is and its period; how to reach it and the notes. */}
              <form id={formId} onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="grid gap-3 @3xl:grid-cols-2">
                <div className="grid content-start gap-3">
                  <FormSection title={t('contractors.formSections.identity')}>
                    <FormItem label={t('contractors.fields.title')} htmlFor="contractorTitle" className="@sm:col-span-2" asterisk>
                      <Input id="contractorTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
                    </FormItem>
                    <FormItem label={t('contractors.fields.contactorType')} htmlFor="contractorType" asterisk>
                      <SearchableSelect id="contractorType" value={contactorType} required
                        onChange={(nextValue) => setContactorType(Number(nextValue) as ContactorType)}>
                        {CONTACTOR_TYPE_OPTIONS.map((value) => (
                          <option key={value} value={value}>{t(`contractors.contactorTypes.${value}`)}</option>
                        ))}
                      </SearchableSelect>
                    </FormItem>
                    <FormItem label={t('contractors.fields.economicCode')} htmlFor="contractorEconomicCode">
                      <Input id="contractorEconomicCode" value={economicCode} onChange={(event) => setEconomicCode(event.target.value)} />
                    </FormItem>
                    <FormItem label={t('contractors.fields.subjectOfActivity')} htmlFor="contractorSubject">
                      <Input id="contractorSubject" value={subjectOfActivity} onChange={(event) => setSubjectOfActivity(event.target.value)} />
                    </FormItem>
                    <div className="flex items-end">
                      <label className={CHECK_TILE_CLASS}>
                        <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
                        {t('contractors.fields.isActive')}
                      </label>
                    </div>
                  </FormSection>
                  <FormSection title={t('contractors.formSections.term')}>
                    <FormItem label={t('contractors.fields.startDate')} htmlFor="contractorStartDate">
                      <DateInput id="contractorStartDate" value={startDate} onChange={setStartDate} />
                    </FormItem>
                    <FormItem label={t('contractors.fields.endDate')} htmlFor="contractorEndDate">
                      <DateInput id="contractorEndDate" value={endDate} onChange={setEndDate} />
                    </FormItem>
                  </FormSection>
                </div>
                <div className="grid content-start gap-3">
                  <FormSection title={t('contractors.formSections.contact')}>
                    <FormItem label={t('contractors.fields.phoneNumber')} htmlFor="contractorPhone" className="@sm:col-span-2">
                      <Input id="contractorPhone" dir="ltr" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} />
                    </FormItem>
                    <FormItem label={t('contractors.fields.address')} htmlFor="contractorAddress" className="@sm:col-span-2">
                      <Input id="contractorAddress" textArea rows={2} className="min-h-16!" value={address} onChange={(event) => setAddress(event.target.value)} />
                    </FormItem>
                  </FormSection>
                  <FormSection title={t('contractors.formSections.notes')}>
                    <FormItem label={t('contractors.fields.description')} htmlFor="contractorDescription" className="@sm:col-span-2">
                      <Input id="contractorDescription" textArea rows={2} className="min-h-16!" value={description} onChange={(event) => setDescription(event.target.value)} />
                    </FormItem>
                  </FormSection>
                </div>
              </form>
            </FormContainer>
          </FormTabPanel>

          {/* The grids and dialogs of the other tabs stay outside the form: a submit of a dialog in a portal would bubble to it. */}
          <FormTabPanel state={tabs} tab="contracts">
            {current ? (
              <ContractorContractsTab contractorId={current.id} canEdit={canEditContractors} revision={peopleRevision}
                onChanged={() => { setContractsRevision((value) => value + 1); onRelatedChanged?.(); }} />
            ) : (
              <p className="py-10 text-center text-gray-500 dark:text-gray-400">{t('contractors.saveFirst')}</p>
            )}
          </FormTabPanel>

          {canSeePeople && (
            <FormTabPanel state={tabs} tab="persons">
              {current ? (
                <ContractorPersonsTab contractorId={current.id} canEdit={canEditPeople} revision={contractsRevision}
                  onChanged={() => { setPeopleRevision((value) => value + 1); onRelatedChanged?.(); }} />
              ) : (
                <p className="py-10 text-center text-gray-500 dark:text-gray-400">{t('contractors.saveFirst')}</p>
              )}
            </FormTabPanel>
          )}
        </div>

        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`contractors.errors.${error}`)}</Alert>}
          {created && !error && isOnDetails && <Alert type="success" className="mb-3">{t('contractors.createdNotice')}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            {isOnDetails ? (
              <>
                <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
                <Button variant="solid" type="submit" form={formId} loading={isSubmitting}>
                  {isSubmitting ? t('contractors.saving') : t('contractors.save')}
                </Button>
              </>
            ) : (
              <Button type="button" onClick={onClose}>{t('contractors.close')}</Button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

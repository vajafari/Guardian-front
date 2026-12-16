import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlinePencil } from 'react-icons/hi';
import { getContractorById } from '../api/contractorService';
import type { ContractorFullInfo } from '../types/contractor';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { ContractorContractsTab } from '../components/ContractorContractsTab';
import { ContractorFormDialog } from '../components/ContractorFormDialog';
import { ContractorPersonsTab } from '../components/ContractorPersonsTab';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useDateFormat } from '../hooks/useDateFormat';

export function ContractorDetailPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { canAccess, canEdit } = useMenuAccess();
  const canEditContractors = canEdit(menuCodesForPath('/contractors'));
  const canSeePeople = canAccess(menuCodesForPath('/persons'));
  const canEditPeople = canEditContractors && canEdit(menuCodesForPath('/persons'));
  const [contractor, setContractor] = useState<ContractorFullInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  // The contract section and the people section read each other's changes (the contract choice, the people counts).
  const [contractsRevision, setContractsRevision] = useState(0);
  const [peopleRevision, setPeopleRevision] = useState(0);
  // Contracts or people were changed in the edit form's tabs: both sections are read again (a new key mounts them afresh).
  const [relatedRevision, setRelatedRevision] = useState(0);

  const load = async () => {
    if (!id) return;
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await getContractorById(id);
      setContractor(result);
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const infoFields: Array<{ label: string; value: string }> = contractor
    ? [
        { label: t('contractors.fields.contactorType'), value: t(`contractors.contactorTypes.${contractor.contactorType}`, { defaultValue: String(contractor.contactorType) }) },
        { label: t('contractors.fields.subjectOfActivity'), value: contractor.subjectOfActivity ?? '—' },
        { label: t('contractors.fields.phoneNumber'), value: contractor.phoneNumber ?? '—' },
        { label: t('contractors.fields.economicCode'), value: contractor.economicCode ?? '—' },
        { label: t('contractors.fields.address'), value: contractor.address ?? '—' },
        { label: t('contractors.fields.startDate'), value: formatDate(contractor.startDate) },
        { label: t('contractors.fields.endDate'), value: formatDate(contractor.endDate) },
        { label: t('contractors.fields.isActive'), value: contractor.isActive ? t('persons.detail.yes') : t('persons.detail.no') },
        { label: t('contractors.fields.description'), value: contractor.description ?? '—' },
      ]
    : [];

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="plain" size="sm" icon={<HiOutlineArrowLeft />} onClick={() => navigate('/contractors')}>
            {t('contractors.detail.back')}
          </Button>
          <h1>{contractor ? contractor.title : t('contractors.title')}</h1>
        </div>
        {contractor && (
          <Button size="sm" icon={<HiOutlinePencil />} onClick={() => setIsEditOpen(true)}>
            {t('contractors.editTitle')}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size={28} />
        </div>
      ) : hasError ? (
        <Alert type="danger" className="mb-2">
          <div className="flex items-center justify-between gap-4">
            <span>{t('contractors.detail.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('contractors.retry')}
            </Button>
          </div>
        </Alert>
      ) : !contractor ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('contractors.detail.notFound')}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 mb-6">
            {infoFields.map((field) => (
              <div key={field.label}>
                <div className="text-xs text-gray-500 dark:text-gray-400">{field.label}</div>
                <div className="text-sm">{field.value}</div>
              </div>
            ))}
          </div>

          <h4 className="mb-3 mt-2">{t('contractorContracts.title')}</h4>
          <ContractorContractsTab key={`contracts-${relatedRevision}`} contractorId={contractor.id} canEdit={canEditContractors} revision={peopleRevision}
            onChanged={() => setContractsRevision((value) => value + 1)} />

          {canSeePeople && (
            <>
              <h4 className="mb-3 mt-6">{t('contractors.formTabs.persons')}</h4>
              <ContractorPersonsTab key={`persons-${relatedRevision}`} contractorId={contractor.id} canEdit={canEditPeople} revision={contractsRevision}
                onChanged={() => setPeopleRevision((value) => value + 1)} />
            </>
          )}

          <ContractorFormDialog
            isOpen={isEditOpen}
            contractor={contractor}
            onClose={() => setIsEditOpen(false)}
            onSaved={load}
            onRelatedChanged={() => setRelatedRevision((value) => value + 1)}
          />
        </>
      )}
    </Card>
  );
}

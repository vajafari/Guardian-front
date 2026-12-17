import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import {
  deleteServiceBillingType,
  getServiceBillingTypeById,
  saveServiceBillingType,
  type ServiceBillingTypeGridRow,
} from '../api/serviceBillingTypeService';
import { searchAccountingEntities, searchCostCategories, searchFunds } from '../api/finReferenceDataService';
import { SERVICE_BILLING_TYPE_ENDPOINTS } from '../api/config';
import {
  ServiceBillingTypeError,
  type ServiceBillingType,
  type ServiceBillingTypeErrorCode,
} from '../types/serviceBillingType';
import type { FinAccountingEntity, FinCostCategory, FinFund } from '../types/finReferenceData';
import { Alert, Button, Card, FormItem, Input } from '../components/ui';
import { FormDialogFrame } from '../components/FormDialogFrame';
import { CheckTile, FormSection, FormSectionColumn, FormSectionColumns } from '../components/FormSection';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from '../components/SearchableSelect';

function mapServiceBillingTypeGridRow(row: ServiceBillingTypeGridRow): ServiceBillingType {
  return {
    id: row.Id,
    accountingEntityId: row.AccountingEntityId,
    title: row.Title,
    defaultAmount: row.DefaultAmount,
    fundId: row.FundId,
    costCategoryId: row.CostCategoryId || null,
    isActive: row.IsActive,
    description: null,
  };
}

export function ServiceBillingTypesPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingType, setEditingType] = useState<ServiceBillingType | null>(null);
  const [deletingType, setDeletingType] = useState<ServiceBillingType | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);

  const openAdd = () => {
    setEditingType(null);
    setIsFormOpen(true);
  };

  const openEdit = (row: ServiceBillingTypeGridRow) => {
    setEditingType(mapServiceBillingTypeGridRow(row));
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingType) return;
    setIsDeleting(true);
    try {
      await deleteServiceBillingType(deletingType.id);
      setDeletingType(null);
      gridRef.current?.reload();
    } catch {
      setHasError(true);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('serviceBillingTypes.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('serviceBillingTypes.addButton')}
        </Button>
      </div>

      <GridView<ServiceBillingTypeGridRow>
        ref={gridRef}
        dataUrl={SERVICE_BILLING_TYPE_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('serviceBillingTypes.empty')}
        columns={[
          {
            propertyName: 'Title',
            header: t('serviceBillingTypes.fields.title'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'DefaultAmount',
            header: t('serviceBillingTypes.fields.defaultAmount'),
            render: (row) => (row.DefaultAmount != null ? row.DefaultAmount.toLocaleString() : '—'),
          },
          {
            propertyName: 'FundTitle',
            header: t('serviceBillingTypes.fields.fund'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'IsActive',
            header: t('serviceBillingTypes.fields.isActive'),
            sortable: true,
            render: (row) => (row.IsActive ? t('persons.detail.yes') : t('persons.detail.no')),
          },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => openEdit(row)} />
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlineTrash />}
              onClick={() => setDeletingType(mapServiceBillingTypeGridRow(row))}
            />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('serviceBillingTypes.loadError')}
        </Alert>
      )}

      <ServiceBillingTypeFormDialog
        isOpen={isFormOpen}
        serviceBillingType={editingType}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      <ConfirmDialog
        isOpen={!!deletingType}
        message={t('serviceBillingTypes.deleteConfirm', { title: deletingType?.title })}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingType(null)}
      />
    </Card>
  );
}

interface ServiceBillingTypeFormDialogProps {
  isOpen: boolean;
  serviceBillingType: ServiceBillingType | null;
  onClose: () => void;
  onSaved: () => void;
}

function ServiceBillingTypeFormDialog({ isOpen, serviceBillingType, onClose, onSaved }: ServiceBillingTypeFormDialogProps) {
  const { t } = useTranslation();
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [title, setTitle] = useState('');
  const [defaultAmount, setDefaultAmount] = useState('');
  const [fundId, setFundId] = useState('');
  const [costCategoryId, setCostCategoryId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState('');

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [funds, setFunds] = useState<FinFund[]>([]);
  const [costCategories, setCostCategories] = useState<FinCostCategory[]>([]);

  // The grid row has no description and Update replaces it with what it is sent: an edit reads the whole record first.
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<ServiceBillingTypeErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ServiceBillingTypeErrorCode | null>(null);

  const isEdit = serviceBillingType !== null;

  // CostCategoryId must be a leaf — a category used as another's parent is rejected by the backend (37227).
  const leafCostCategories = costCategories.filter(
    (category) => !costCategories.some((other) => other.parentCostCategoryId === category.id),
  );

  // Every field from a record: the grid row first (so the dialog is not empty), then the whole record read by id.
  const fill = (source: ServiceBillingType | null) => {
    setAccountingEntityId(source?.accountingEntityId ?? '');
    setTitle(source?.title ?? '');
    setDefaultAmount(source?.defaultAmount != null ? String(source.defaultAmount) : '');
    setFundId(source?.fundId ?? '');
    setCostCategoryId(source?.costCategoryId ?? '');
    setIsActive(source?.isActive ?? true);
    setDescription(source?.description ?? '');
  };

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    fill(serviceBillingType);
    setError(null);
    setLoadError(null);
    Promise.all([searchAccountingEntities(), searchFunds(), searchCostCategories()]).then(([entities, fundsResult, categories]) => {
      if (!isCurrent) return;
      setAccountingEntities(entities);
      setFunds(fundsResult);
      setCostCategories(categories);
    });
    if (serviceBillingType) {
      setIsLoading(true);
      getServiceBillingTypeById(serviceBillingType.id)
        .then((full) => isCurrent && fill(full))
        .catch((err) => isCurrent && setLoadError(err instanceof ServiceBillingTypeError ? err.code : 'load-failed'))
        .finally(() => isCurrent && setIsLoading(false));
    } else {
      setIsLoading(false);
    }
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, serviceBillingType]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading || loadError) return;
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: serviceBillingType?.id ?? crypto.randomUUID(),
      accountingEntityId,
      title,
      defaultAmount: defaultAmount ? Number(defaultAmount) : null,
      fundId,
      costCategoryId: costCategoryId || null,
      isActive,
      description: description || null,
    };

    try {
      await saveServiceBillingType(payload, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ServiceBillingTypeError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={900}
      title={isEdit ? withObjectName(t('serviceBillingTypes.editTitle'), serviceBillingType?.title) : t('serviceBillingTypes.addTitle')}
      onSubmit={handleSubmit}
      error={(loadError ?? error) ? t(`serviceBillingTypes.errors.${loadError ?? error}`) : null}
      submitLabel={isSubmitting ? t('serviceBillingTypes.saving') : t('serviceBillingTypes.save')} isSubmitting={isSubmitting || isLoading}
      submitDisabled={Boolean(loadError)}>
      <FormSectionColumns>
        <FormSectionColumn>
          <FormSection title={t('serviceBillingTypes.formSections.identity')} disabled={isLoading}>
            <FormItem label={t('serviceBillingTypes.fields.accountingEntity')} htmlFor="serviceBillingTypeAccountingEntity">
              <SearchableSelect
                id="serviceBillingTypeAccountingEntity"
                value={accountingEntityId}
                onChange={(value) => setAccountingEntityId(value)}
                disabled={isEdit}
                required
              >
                <option value="">—</option>
                {accountingEntities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('serviceBillingTypes.fields.title')} htmlFor="serviceBillingTypeTitle">
              <Input id="serviceBillingTypeTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('serviceBillingTypes.fields.defaultAmount')} htmlFor="serviceBillingTypeDefaultAmount">
              <Input
                id="serviceBillingTypeDefaultAmount"
                type="number"
                min={0}
                value={defaultAmount}
                onChange={(event) => setDefaultAmount(event.target.value)}
              />
            </FormItem>
            <CheckTile checked={isActive} onChange={setIsActive}>
              {t('serviceBillingTypes.fields.isActive')}
            </CheckTile>
            <FormItem label={t('serviceBillingTypes.fields.description')} htmlFor="serviceBillingTypeDescription" className="@sm:col-span-2">
              <Input
                id="serviceBillingTypeDescription"
                textArea className="min-h-16"
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </FormItem>
          </FormSection>
        </FormSectionColumn>

        <FormSectionColumn>
          <FormSection title={t('serviceBillingTypes.formSections.accounting')} disabled={isLoading}>
            <FormItem label={t('serviceBillingTypes.fields.fund')} htmlFor="serviceBillingTypeFund">
              <SearchableSelect
                id="serviceBillingTypeFund"
                value={fundId}
                onChange={(value) => setFundId(value)}
                required
              >
                <option value="">—</option>
                {funds.map((fund) => (
                  <option key={fund.id} value={fund.id}>
                    {fund.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('serviceBillingTypes.fields.costCategory')} htmlFor="serviceBillingTypeCostCategory">
              <SearchableSelect
                id="serviceBillingTypeCostCategory"
                value={costCategoryId}
                onChange={(value) => setCostCategoryId(value)}
              >
                <option value="">—</option>
                {leafCostCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </FormSection>
        </FormSectionColumn>
      </FormSectionColumns>
    </FormDialogFrame>
  );
}

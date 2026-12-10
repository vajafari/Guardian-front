import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlineBan, HiOutlinePlus } from 'react-icons/hi';
import type { UnidentifiedDepositGridRow } from '../api/unidentifiedDepositService';
import { UNIDENTIFIED_DEPOSIT_ENDPOINTS } from '../api/config';
import { Button, Card } from '../components/ui';
import { UnidentifiedDepositFormDialog } from '../components/UnidentifiedDepositFormDialog';
import { UnidentifiedDepositCancelDialog } from '../components/UnidentifiedDepositCancelDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function UnidentifiedDepositsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('unidentifiedDeposits.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsFormOpen(true)}>
          {t('unidentifiedDeposits.addButton')}
        </Button>
      </div>

      <GridView<UnidentifiedDepositGridRow>
        ref={gridRef}
        dataUrl={UNIDENTIFIED_DEPOSIT_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('unidentifiedDeposits.empty')}
        onRowClick={(row) => navigate(`/fin/unidentified-deposits/${row.Id}`)}
        columns={[
          {
            propertyName: 'DocumentNumber',
            header: t('unidentifiedDeposits.fields.documentNumber'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'DocumentDate',
            dataType: 'date',
            header: t('unidentifiedDeposits.fields.documentDate'),
            sortable: true,
          },
          {
            propertyName: 'CashAccountTitle',
            header: t('unidentifiedDeposits.fields.cashAccount'),
            filterOperator: 'like',
          },
          {
            propertyName: 'Amount',
            header: t('unidentifiedDeposits.fields.amount'),
            sortable: true,
            render: (row) => row.Amount.toLocaleString(),
          },
          {
            propertyName: 'IdentifiedByReceiptId',
            header: t('unidentifiedDeposits.fields.identified'),
            render: (row) => (row.IdentifiedByReceiptId ? t('unidentifiedDeposits.identified.yes') : t('unidentifiedDeposits.identified.no')),
          },
          {
            propertyName: 'Status',
            header: t('unidentifiedDeposits.fields.status'),
            render: (row) => t(`unidentifiedDeposits.statuses.${row.Status}`),
          },
        ]}
        actions={(row) =>
          row.Status === 2 ? (
            <Button variant="plain" size="xs" icon={<HiOutlineBan />} onClick={() => setCancellingId(row.Id)} />
          ) : null
        }
      />

      <UnidentifiedDepositFormDialog isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <UnidentifiedDepositCancelDialog
        isOpen={!!cancellingId}
        unidentifiedDepositId={cancellingId}
        onClose={() => setCancellingId(null)}
        onCancelled={() => gridRef.current?.reload()}
      />
    </Card>
  );
}

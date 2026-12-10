import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlineBan, HiOutlinePlus } from 'react-icons/hi';
import type { ForgivenessGridRow } from '../api/forgivenessService';
import { FORGIVENESS_ENDPOINTS } from '../api/config';
import { Button, Card } from '../components/ui';
import { ForgivenessFormDialog } from '../components/ForgivenessFormDialog';
import { ForgivenessCancelDialog } from '../components/ForgivenessCancelDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function ForgivenessesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('forgivenesses.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsFormOpen(true)}>
          {t('forgivenesses.addButton')}
        </Button>
      </div>

      <GridView<ForgivenessGridRow>
        ref={gridRef}
        dataUrl={FORGIVENESS_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('forgivenesses.empty')}
        onRowClick={(row) => navigate(`/fin/forgivenesses/${row.Id}`)}
        columns={[
          {
            propertyName: 'DocumentNumber',
            header: t('forgivenesses.fields.documentNumber'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'DocumentDate',
            dataType: 'date',
            header: t('forgivenesses.fields.documentDate'),
            sortable: true,
          },
          {
            propertyName: 'PartyDisplayName',
            header: t('forgivenesses.fields.party'),
            filterOperator: 'like',
          },
          {
            propertyName: 'ForgivenessKind',
            header: t('forgivenesses.fields.forgivenessKind'),
            render: (row) => t(`forgivenesses.forgivenessKinds.${row.ForgivenessKind}`),
          },
          {
            propertyName: 'Amount',
            header: t('forgivenesses.fields.amount'),
            sortable: true,
            render: (row) => row.Amount.toLocaleString(),
          },
          {
            propertyName: 'Status',
            header: t('forgivenesses.fields.status'),
            render: (row) => t(`forgivenesses.statuses.${row.Status}`),
          },
        ]}
        actions={(row) =>
          row.Status === 2 ? (
            <Button variant="plain" size="xs" icon={<HiOutlineBan />} onClick={() => setCancellingId(row.Id)} />
          ) : null
        }
      />

      <ForgivenessFormDialog isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ForgivenessCancelDialog
        isOpen={!!cancellingId}
        forgivenessId={cancellingId}
        onClose={() => setCancellingId(null)}
        onCancelled={() => gridRef.current?.reload()}
      />
    </Card>
  );
}

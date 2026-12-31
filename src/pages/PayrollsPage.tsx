import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlineBan, HiOutlinePlus } from 'react-icons/hi';
import { searchBuildings } from '../api/buildingService';
import type { PayrollGridRow } from '../api/payrollService';
import { PAYROLL_ENDPOINTS } from '../api/config';
import { Button, Card } from '../components/ui';
import { PayrollFormDialog } from '../components/PayrollFormDialog';
import { PayrollCancelDialog } from '../components/PayrollCancelDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { buildingFilter } from '../utils/recordFilters';

export function PayrollsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gridRef = useRef<GridViewHandle>(null);
  const buildings = useFilterRecords(searchBuildings);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('payrolls.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsFormOpen(true)}>
          {t('payrolls.addButton')}
        </Button>
      </div>

      <GridView<PayrollGridRow>
        ref={gridRef}
        dataUrl={PAYROLL_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('payrolls.empty')}
        onRowClick={(row) => navigate(`/fin/payrolls/${row.Id}`)}
        columns={[
          {
            propertyName: 'DocumentNumber',
            header: t('payrolls.fields.documentNumber'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'PeriodStart',
            header: t('payrolls.fields.periodStart'),
            sortable: true,
          },
          {
            propertyName: 'FundTitle',
            header: t('payrolls.fields.fund'),
            filterOperator: 'like',
          },
          {
            propertyName: 'BuildingId',
            header: t('payrolls.fields.building'),
            filter: buildingFilter(buildings),
            render: (row) => buildings.find(({ id }) => id === row.BuildingId)?.title ?? '—',
          },
          {
            propertyName: 'TotalSalary',
            header: t('payrolls.fields.salary'),
            dataType: 'money',
          },
          {
            propertyName: 'TotalInsurance',
            header: t('payrolls.fields.insurance'),
            dataType: 'money',
          },
          {
            propertyName: 'TotalBonusAccrual',
            header: t('payrolls.fields.bonusAccrual'),
            dataType: 'money',
          },
          {
            propertyName: 'Status',
            header: t('payrolls.fields.status'),
            render: (row) => t(`payrolls.statuses.${row.Status}`),
          },
        ]}
        actions={(row) =>
          row.Status === 2 ? (
            <Button variant="plain" size="xs" icon={<HiOutlineBan />} onClick={() => setCancellingId(row.Id)} />
          ) : null
        }
      />

      <PayrollFormDialog isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <PayrollCancelDialog
        isOpen={!!cancellingId}
        payrollId={cancellingId}
        onClose={() => setCancellingId(null)}
        onCancelled={() => gridRef.current?.reload()}
      />
    </Card>
  );
}

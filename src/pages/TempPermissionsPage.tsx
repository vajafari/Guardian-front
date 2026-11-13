import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePlus, HiOutlineTrash, HiOutlinePaperAirplane } from 'react-icons/hi';
import { deleteTempPermission, sendTempPermission } from '../api/tempPermissionService';
import { TEMP_PERMISSION_ENDPOINTS } from '../api/config';
import { TempPermissionError } from '../types/tempPermission';
import { Alert, Button, Card } from '../components/ui';
import { TempPermissionFormDialog } from '../components/TempPermissionFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

interface TempPermissionGridRow {
  Id: string;
  PersonId: string;
  LocationId: string;
  StartDateTime: string;
  EndDateTime: string;
  Description: string;
  LocationNumber: number;
  LocationTitle: string;
  PersonNumberOnDevice: number;
  FirstName: string;
  LastName: string;
  NationalId: string;
}

export function TempPermissionsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const handleSend = async (id: string) => {
    setActionError(null);
    setSendingId(id);
    try {
      await sendTempPermission(id);
    } catch (err) {
      setActionError(t(`tempPermissions.errors.${err instanceof TempPermissionError ? err.code : 'unknown'}`));
    } finally {
      setSendingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deletingId) return;
    setIsDeleting(true);
    setActionError(null);
    try {
      await deleteTempPermission(deletingId);
      setDeletingId(null);
      gridRef.current?.reload();
    } catch (err) {
      setActionError(t(`tempPermissions.errors.${err instanceof TempPermissionError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('tempPermissions.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => setIsFormOpen(true)}>
          {t('tempPermissions.addButton')}
        </Button>
      </div>

      <GridView<TempPermissionGridRow>
        ref={gridRef}
        dataUrl={TEMP_PERMISSION_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('tempPermissions.empty')}
        columns={[
          {
            propertyName: 'FirstName',
            header: t('tempPermissions.fields.person'),
            render: (row) => [row.FirstName, row.LastName].filter(Boolean).join(' ') || String(row.PersonNumberOnDevice),
          },
          {
            propertyName: 'LocationTitle',
            header: t('tempPermissions.fields.location'),
            render: (row) => row.LocationTitle || '—',
          },
          {
            propertyName: 'StartDateTime',
            header: t('tempPermissions.fields.startDateTime'),
            sortable: true,
          },
          {
            propertyName: 'EndDateTime',
            header: t('tempPermissions.fields.endDateTime'),
            sortable: true,
          },
        ]}
        actions={(row) => (
          <>
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlinePaperAirplane />}
              loading={sendingId === row.Id}
              onClick={() => handleSend(row.Id)}
            >
              {t('tempPermissions.sendButton')}
            </Button>
            <Button variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => setDeletingId(row.Id)} />
          </>
        )}
      />

      {actionError && (
        <Alert type="danger" className="mt-2">
          {actionError}
        </Alert>
      )}

      <TempPermissionFormDialog isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deletingId}
        message={t('tempPermissions.deleteConfirm')}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingId(null)}
      />
    </Card>
  );
}

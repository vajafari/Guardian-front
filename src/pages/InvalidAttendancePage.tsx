import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineEye } from 'react-icons/hi';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import { searchBuildings } from '../api/buildingService';
import { ATTENDANCE_ENDPOINTS } from '../api/config';
import { EventDetailsDialog } from '../components/EventDetailsDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { Button, Card } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';
import { REFUSAL_REASONS } from '../data/refusalReasons';
import { useFilterRecords } from '../hooks/useFilterRecords';
import type { InvalidAttendanceGridRow } from '../types/attendance';
import type { EventDetails } from '../types/eventDetails';
import { invalidAttendanceDetails, refusalReasonText } from '../utils/eventDetails';
import { buildingFilter, doorFilter } from '../utils/recordFilters';

/** AttendanceInvalidGridViewReport: only its write access saves a description (the page also opens with another menu). */
const INVALID_ATTENDANCE_REPORT_MENU = 10062;

export function InvalidAttendancePage() {
  const { t } = useTranslation();
  const { canEdit } = useMenuAccess();
  const gridRef = useRef<GridViewHandle>(null);
  const [details, setDetails] = useState<EventDetails | null>(null);
  const buildings = useFilterRecords(searchBuildings);
  const doors = useFilterRecords(searchAllBuildingDoors);

  return (
    <Card>
      <h1 className="mb-4">{t('attendanceReports.invalidAttendance.title')}</h1>

      <GridView<InvalidAttendanceGridRow>
        ref={gridRef}
        dataUrl={ATTENDANCE_ENDPOINTS.gridViewInvalid}
        rowKey={(row) => row.Id}
        emptyText={t('attendanceReports.empty')}
        columns={[
          {
            propertyName: 'FirstName',
            header: t('attendanceReports.fields.person'),
            render: (row) => [row.FirstName, row.LastName].filter(Boolean).join(' ') || row.PersonCurrentNumberOnDevice || '—',
          },
          {
            propertyName: 'AttendanceDateTime',
            dataType: 'dateTime',
            header: t('attendanceReports.fields.dateTime'),
            sortable: true,
          },
          {
            propertyName: 'BuildingTitle',
            header: t('attendanceReports.fields.building'),
            filter: buildingFilter(buildings),
            render: (row) => row.BuildingTitle || '—',
          },
          {
            propertyName: 'DoorTitle',
            header: t('attendanceReports.fields.door'),
            filter: doorFilter(doors),
            render: (row) => row.DoorTitle || '—',
          },
          {
            propertyName: 'RfCardNumber',
            header: t('attendanceReports.fields.cardNumber'),
            filterOperator: 'like',
            render: (row) => row.RfCardNumber || '—',
          },
          {
            propertyName: 'ValidateResult',
            header: t('attendanceReports.fields.refusalReason'),
            sortable: true,
            filter: { type: 'multiSelect', options: REFUSAL_REASONS.map((code) => ({ value: String(code), label: refusalReasonText(t, code) })) },
            render: (row) => refusalReasonText(t, row.ValidateResult),
          },
          {
            propertyName: 'AttendanceDescription',
            header: t('attendanceReports.fields.description'),
            filterOperator: 'like',
            render: (row) => row.AttendanceDescription || '—',
          },
        ]}
        actions={(row) => (
          <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('attendanceReports.details.button')}
            title={t('attendanceReports.details.button')} onClick={() => setDetails(invalidAttendanceDetails(row))} />
        )}
      />

      <EventDetailsDialog details={details} canEditDescription={canEdit([INVALID_ATTENDANCE_REPORT_MENU])}
        onClose={() => setDetails(null)} onDescriptionSaved={() => gridRef.current?.reload()} />
    </Card>
  );
}

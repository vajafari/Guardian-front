import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineEye } from 'react-icons/hi';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import { searchBuildings } from '../api/buildingService';
import { ATTENDANCE_ENDPOINTS } from '../api/config';
import { listDevicesOfReports } from '../api/deviceService';
import { EventDetailsDialog } from '../components/EventDetailsDialog';
import { GridView } from '../components/GridView';
import { Button, Card } from '../components/ui';
import { useFilterRecords } from '../hooks/useFilterRecords';
import type { AttendanceGridRow } from '../types/attendance';
import type { EventDetails } from '../types/eventDetails';
import { attendanceDetails } from '../utils/eventDetails';
import { buildingFilter, deviceFilter, doorFilter } from '../utils/recordFilters';

export function AttendancePage() {
  const { t } = useTranslation();
  const [details, setDetails] = useState<EventDetails | null>(null);
  const buildings = useFilterRecords(searchBuildings);
  const devices = useFilterRecords(listDevicesOfReports);
  const doors = useFilterRecords(searchAllBuildingDoors);

  return (
    <Card>
      <h1 className="mb-4">{t('attendanceReports.attendance.title')}</h1>

      <GridView<AttendanceGridRow>
        dataUrl={ATTENDANCE_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('attendanceReports.empty')}
        columns={[
          {
            propertyName: 'FirstName',
            header: t('attendanceReports.fields.person'),
            render: (row) => [row.FirstName, row.LastName].filter(Boolean).join(' ') || String(row.PersonCurrentNumberOnDevice),
          },
          {
            propertyName: 'AttendanceDateTime',
            dataType: 'dateTime',
            header: t('attendanceReports.fields.dateTime'),
            sortable: true,
            filter: { type: 'dateTimeRange' },
          },
          {
            propertyName: 'BuildingTitle',
            header: t('attendanceReports.fields.building'),
            filter: buildingFilter(buildings),
            render: (row) => row.BuildingTitle || '—',
          },
          {
            propertyName: 'DeviceTitle',
            header: t('attendanceReports.fields.device'),
            filter: deviceFilter(devices),
            render: (row) => row.DeviceTitle || '—',
          },
          {
            propertyName: 'DoorTitle',
            header: t('attendanceReports.fields.door'),
            filter: doorFilter(doors),
            render: (row) => row.DoorTitle || '—',
          },
          {
            propertyName: 'IoType',
            header: t('attendanceReports.fields.ioType'),
            render: (row) => t(`attendanceReports.ioTypes.${row.IoType}`),
          },
          {
            propertyName: 'AttendanceSource',
            header: t('attendanceReports.fields.source'),
            render: (row) => t(`attendanceReports.sources.${row.AttendanceSource}`),
          },
        ]}
        // A traffic that was typed by hand without a device has nothing more to show.
        actions={(row) => (row.DeviceId || row.CameraId) && (
          <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('attendanceReports.details.button')}
            title={t('attendanceReports.details.button')} onClick={() => setDetails(attendanceDetails(row))} />
        )}
      />

      <EventDetailsDialog details={details} onClose={() => setDetails(null)} />
    </Card>
  );
}

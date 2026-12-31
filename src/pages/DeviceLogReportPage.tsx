import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineEye } from 'react-icons/hi';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import { searchBuildings } from '../api/buildingService';
import { DEVICE_LOG_ENDPOINTS } from '../api/config';
import { listDevicesOfReports } from '../api/deviceService';
import { EventDetailsDialog } from '../components/EventDetailsDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { Button, Card } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';
import { DEVICE_LOG_EVENTS } from '../data/deviceEvents';
import { menuCodesForPath } from '../data/menuAccess';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { useProducerLabel } from '../hooks/useProducerLabel';
import type { DeviceLogGridRow } from '../types/attendance';
import type { EventDetails } from '../types/eventDetails';
import { deviceEventDetails } from '../utils/eventDetails';
import { buildingFilter, deviceFilter, doorFilter } from '../utils/recordFilters';

/** ProducerEnumeration. */
const PRODUCERS = [16, 1, 2, 4, 8];

/** What the boards and the readers reported besides the traffic: a door forced or held open, the exit button, a relay fault, ... */
export function DeviceLogReportPage() {
  const { t } = useTranslation();
  const { canEdit } = useMenuAccess();
  const producerLabel = useProducerLabel();
  const gridRef = useRef<GridViewHandle>(null);
  const [details, setDetails] = useState<EventDetails | null>(null);
  const buildings = useFilterRecords(searchBuildings);
  const devices = useFilterRecords(listDevicesOfReports);
  const doors = useFilterRecords(searchAllBuildingDoors);

  return (
    <Card>
      <h1 className="mb-4">{t('attendanceReports.deviceEvents.title')}</h1>

      <GridView<DeviceLogGridRow>
        ref={gridRef}
        dataUrl={DEVICE_LOG_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('attendanceReports.empty')}
        defaultSort={[{ propertyName: 'LogDateTime', direction: 'desc' }]}
        columns={[
          {
            propertyName: 'LogType',
            header: t('attendanceReports.fields.event'),
            sortable: true,
            filter: { type: 'multiSelect', options: DEVICE_LOG_EVENTS.map((value) => ({ value: String(value), label: t(`deviceEvents.${value}`) })) },
            render: (row) => t(`deviceEvents.${row.LogType}`),
            className: 'font-semibold',
          },
          {
            propertyName: 'LogDateTime',
            dataType: 'dateTime',
            header: t('attendanceReports.fields.dateTime'),
            sortable: true,
            filter: { type: 'dateTimeRange' },
          },
          { propertyName: 'BuildingTitle', header: t('attendanceReports.fields.building'), sortable: true, filter: buildingFilter(buildings) },
          { propertyName: 'DoorTitle', header: t('attendanceReports.fields.door'), sortable: true, filter: doorFilter(doors) },
          { propertyName: 'DeviceTitle', header: t('attendanceReports.fields.device'), sortable: true, filter: deviceFilter(devices) },
          {
            propertyName: 'ProducerNumber',
            header: t('attendanceReports.fields.producer'),
            sortable: true,
            filter: { type: 'multiSelect', options: PRODUCERS.map((producer) => ({ value: String(producer), label: t(`applicationInfo.producers.${producer}`) })) },
            render: (row) => producerLabel(row.ProducerNumber, row.SdkVersion),
          },
          {
            propertyName: 'PersonNumberOnDevice',
            header: t('attendanceReports.fields.personNumberOnDevice'),
            sortable: true,
            filterOperator: 'equal',
            className: 'tabular-nums',
            render: (row) => row.PersonNumberOnDevice || '—',
          },
          {
            propertyName: 'FirstName',
            header: t('attendanceReports.fields.person'),
            render: (row) => [row.FirstName, row.LastName].filter(Boolean).join(' ') || '—',
          },
          {
            propertyName: 'Description',
            header: t('attendanceReports.fields.description'),
            filterOperator: 'like',
            render: (row) => row.Description || '—',
          },
        ]}
        actions={(row) => (
          <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('attendanceReports.details.button')}
            title={t('attendanceReports.details.button')} onClick={() => setDetails(deviceEventDetails(row))} />
        )}
      />

      <EventDetailsDialog details={details} canEditDescription={canEdit(menuCodesForPath('/device-log-report'))}
        onClose={() => setDetails(null)} onDescriptionSaved={() => gridRef.current?.reload()} />
    </Card>
  );
}

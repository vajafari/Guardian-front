import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineEye } from 'react-icons/hi';
import { ATTENDANCE_ENDPOINTS } from '../api/config';
import { listParkings } from '../api/parkingService';
import { EventDetailsDialog } from '../components/EventDetailsDialog';
import { GridView } from '../components/GridView';
import { Button, Card } from '../components/ui';
import { useFilterRecords } from '../hooks/useFilterRecords';
import type { CarInParkingGridRow } from '../types/attendance';
import type { EventDetails } from '../types/eventDetails';
import { plateDisplayText } from '../utils/carPlate';
import { carInParkingDetails } from '../utils/eventDetails';
import { buildingOfFilter, parkingFilter } from '../utils/recordFilters';

export function CarsInParkingPage() {
  const { t } = useTranslation();
  const [details, setDetails] = useState<EventDetails | null>(null);
  const parkings = useFilterRecords(listParkings);

  return (
    <Card>
      <h1 className="mb-4">{t('attendanceReports.carsInParking.title')}</h1>

      <GridView<CarInParkingGridRow>
        dataUrl={ATTENDANCE_ENDPOINTS.gridViewCarsInParking}
        rowKey={(row) => String(row.Id)}
        emptyText={t('attendanceReports.empty')}
        columns={[
          {
            propertyName: 'PlateString',
            header: t('attendanceReports.fields.plate'),
            filterOperator: 'like',
            // A plate is stored in printed order ("12 ب 345 67"): kept left to right in RTL.
            render: (row) => (row.PlateString ? <bdi dir="ltr">{plateDisplayText(row.PlateString)}</bdi> : '—'),
          },
          {
            propertyName: 'FirstName',
            header: t('attendanceReports.fields.person'),
            render: (row) => [row.FirstName, row.LastName].filter(Boolean).join(' ') || '—',
          },
          {
            propertyName: 'ParkingTitle',
            header: t('attendanceReports.fields.parking'),
            sortable: true,
            filter: parkingFilter(parkings),
            render: (row) => row.ParkingTitle || '—',
          },
          {
            propertyName: 'BuildingTitle',
            header: t('attendanceReports.fields.building'),
            sortable: true,
            filter: buildingOfFilter(parkings),
            render: (row) => row.BuildingTitle || '—',
          },
          {
            propertyName: 'AttendanceDateTime',
            dataType: 'dateTime',
            header: t('attendanceReports.fields.entranceTime'),
            sortable: true,
          },
        ]}
        // An entrance that was typed by hand without a device has nothing more to show.
        actions={(row) => (row.DeviceId || row.CameraId) && (
          <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('attendanceReports.details.button')}
            title={t('attendanceReports.details.button')} onClick={() => setDetails(carInParkingDetails(row))} />
        )}
      />

      <EventDetailsDialog details={details} onClose={() => setDetails(null)} />
    </Card>
  );
}

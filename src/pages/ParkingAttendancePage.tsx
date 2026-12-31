import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ATTENDANCE_ENDPOINTS } from '../api/config';
import { listParkings } from '../api/parkingService';
import { EventDetailsDialog } from '../components/EventDetailsDialog';
import { GridView } from '../components/GridView';
import { Button, Card } from '../components/ui';
import { useFilterRecords } from '../hooks/useFilterRecords';
import type { ParkingAttendanceGridRow } from '../types/attendance';
import type { EventDetails } from '../types/eventDetails';
import { plateDisplayText } from '../utils/carPlate';
import { parkingAttendanceDetails } from '../utils/eventDetails';
import { buildingOfFilter, parkingFilter } from '../utils/recordFilters';

export function ParkingAttendancePage() {
  const { t } = useTranslation();
  const [details, setDetails] = useState<EventDetails | null>(null);
  const parkings = useFilterRecords(listParkings);

  return (
    <Card>
      <h1 className="mb-4">{t('attendanceReports.parkingAttendance.title')}</h1>

      <GridView<ParkingAttendanceGridRow>
        dataUrl={ATTENDANCE_ENDPOINTS.gridViewParking}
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
            render: (row) => [row.FirstName, row.LastName].filter(Boolean).join(' ') || String(row.PersonCurrentNumberOnDevice),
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
            propertyName: 'EntranceAttendanceDateTime',
            dataType: 'dateTime',
            header: t('attendanceReports.fields.entranceTime'),
            sortable: true,
          },
          {
            propertyName: 'ExitAttendanceDateTime',
            dataType: 'dateTime',
            header: t('attendanceReports.fields.exitTime'),
            sortable: true,
          },
        ]}
        // One row is a pair of two traffics, each with its own photos and movies.
        actions={(row) => (['entrance', 'exit'] as const).map((side) => {
          const sideDetails = parkingAttendanceDetails(row, side);
          return sideDetails && (
            <Button key={side} variant="plain" size="xs" onClick={() => setDetails(sideDetails)}>
              {t(`attendanceReports.details.${side}Button`)}
            </Button>
          );
        })}
      />

      <EventDetailsDialog details={details} onClose={() => setDetails(null)} />
    </Card>
  );
}

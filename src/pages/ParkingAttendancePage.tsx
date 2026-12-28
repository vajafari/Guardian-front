import { useTranslation } from 'react-i18next';
import { ATTENDANCE_ENDPOINTS } from '../api/config';
import { Card } from '../components/ui';
import { GridView } from '../components/GridView';
import { plateDisplayText } from '../utils/carPlate';

interface ParkingAttendanceGridRow {
  Id: number;
  PlateString: string;
  CarTitle: string;
  ParkingTitle: string;
  BuildingTitle: string;
  EntranceAttendanceDateTime: string | null;
  ExitAttendanceDateTime: string | null;
  FirstName: string;
  LastName: string;
  PersonCurrentNumberOnDevice: number;
}

export function ParkingAttendancePage() {
  const { t } = useTranslation();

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
            filterOperator: 'like',
            render: (row) => row.ParkingTitle || '—',
          },
          {
            propertyName: 'BuildingTitle',
            header: t('attendanceReports.fields.building'),
            sortable: true,
            filterOperator: 'like',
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
      />
    </Card>
  );
}

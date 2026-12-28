import { useTranslation } from 'react-i18next';
import { ATTENDANCE_ENDPOINTS } from '../api/config';
import { Card } from '../components/ui';
import { GridView } from '../components/GridView';
import { plateDisplayText } from '../utils/carPlate';

interface CarsInParkingGridRow {
  Id: number;
  PlateString: string;
  ParkingTitle: string;
  BuildingTitle: string;
  AttendanceDateTime: string;
  FirstName: string;
  LastName: string;
}

export function CarsInParkingPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <h1 className="mb-4">{t('attendanceReports.carsInParking.title')}</h1>

      <GridView<CarsInParkingGridRow>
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
            propertyName: 'AttendanceDateTime',
            dataType: 'dateTime',
            header: t('attendanceReports.fields.entranceTime'),
            sortable: true,
          },
        ]}
      />
    </Card>
  );
}

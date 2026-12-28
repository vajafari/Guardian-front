import { useTranslation } from 'react-i18next';
import { ATTENDANCE_ENDPOINTS } from '../api/config';
import { Card } from '../components/ui';
import { GridView } from '../components/GridView';

interface InvalidAttendanceGridRow {
  Id: string;
  AttendanceDateTime: string;
  /** The building of the reader or camera that read the pass. */
  BuildingTitle: string;
  DoorTitle: string;
  RfCardNumber: string;
  AttendanceDescription: string;
  FirstName: string;
  LastName: string;
  PersonCurrentNumberOnDevice: number;
}

export function InvalidAttendancePage() {
  const { t } = useTranslation();

  return (
    <Card>
      <h1 className="mb-4">{t('attendanceReports.invalidAttendance.title')}</h1>

      <GridView<InvalidAttendanceGridRow>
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
            filterOperator: 'like',
            render: (row) => row.BuildingTitle || '—',
          },
          {
            propertyName: 'DoorTitle',
            header: t('attendanceReports.fields.door'),
            filterOperator: 'like',
            render: (row) => row.DoorTitle || '—',
          },
          {
            propertyName: 'RfCardNumber',
            header: t('attendanceReports.fields.cardNumber'),
            filterOperator: 'like',
            render: (row) => row.RfCardNumber || '—',
          },
          {
            propertyName: 'AttendanceDescription',
            header: t('attendanceReports.fields.reason'),
            render: (row) => row.AttendanceDescription || '—',
          },
        ]}
      />
    </Card>
  );
}

import { useTranslation } from 'react-i18next';
import { ATTENDANCE_ENDPOINTS } from '../api/config';
import { Card } from '../components/ui';
import { GridView } from '../components/GridView';

interface AttendanceGridRow {
  Id: string;
  AttendanceDateTime: string;
  /** The building of the reader or camera that read the pass. */
  BuildingTitle: string;
  DeviceTitle: string;
  DoorTitle: string;
  AttendanceSource: number;
  IoType: number;
  FirstName: string;
  LastName: string;
  PersonCurrentNumberOnDevice: number;
}

export function AttendancePage() {
  const { t } = useTranslation();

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
            filterOperator: 'like',
            render: (row) => row.BuildingTitle || '—',
          },
          {
            propertyName: 'DeviceTitle',
            header: t('attendanceReports.fields.device'),
            filterOperator: 'like',
            render: (row) => row.DeviceTitle || '—',
          },
          {
            propertyName: 'DoorTitle',
            header: t('attendanceReports.fields.door'),
            filterOperator: 'like',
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
      />
    </Card>
  );
}

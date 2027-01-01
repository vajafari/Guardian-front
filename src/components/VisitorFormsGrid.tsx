import type { ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { useDateFormat } from '../hooks/useDateFormat';
import { useParkingModule } from '../hooks/useParkingModule';
import type { GridViewFilterGroup } from '../api/gridViewProtocol';
import type { GridViewColumn, GridViewColumnFilter } from '../types/gridView';
import { VISITOR_FORM_STATUSES, type VisitorFormGridRow } from '../types/visitorForm';
import { VISITOR_IDENTIFICATION_TYPES } from '../types/visitorSetting';
import { visitorCarPlatesText, visitorPlaceTitle, visitorRecurrenceText } from '../utils/visitorForm';
import { GridView, type GridViewHandle } from './GridView';
import { VisitorFormStatusBadge } from './VisitorFormStatusBadge';

type ColumnName = 'FullName' | 'BuildingTitle' | 'PlaceTitle' | 'StartDateTime' | 'EndDateTime' | 'IsRecurring' | 'Status' | 'MobileNumber'
  | 'IdentificationType' | 'IdentificationCardValue' | 'IsCardReturned' | 'CarPlates' | 'ParkPlaceGroupTitle' | 'ResidentPersonFullName' | 'InsertedByPersonFullName' | 'ReviewedAt' | 'ReviewedByPersonFullName' | 'RejectReason' | 'Description';

interface VisitorFormsGridProps {
  dataUrl: string;
  profileKey: string;
  emptyText: string;
  /** The columns of the page, in their order. */
  columns: readonly ColumnName[];
  /** The buildings and the places that the user of the page may choose in the filters; without a choice the column has no filter. */
  buildingFilter?: GridViewColumnFilter;
  placeFilter?: GridViewColumnFilter;
  parkPlaceGroupFilter?: GridViewColumnFilter;
  externalFilters?: readonly GridViewFilterGroup[];
  actions: (row: VisitorFormGridRow) => ReactNode;
  ref?: Ref<GridViewHandle>;
}

/** The columns about the cars of the guests, which an installation without the parking module does not have. */
const CAR_COLUMNS: readonly ColumnName[] = ['CarPlates', 'ParkPlaceGroupTitle'];

/** The guest forms, the newest visit first: of the staff, of the manager who answers the requests, and of a resident. Each page names its columns. */
export function VisitorFormsGrid({ columns, buildingFilter, placeFilter, parkPlaceGroupFilter, ...grid }: VisitorFormsGridProps) {
  const { t } = useTranslation();
  const { language, formatDateTime } = useDateFormat();
  const hasParking = useParkingModule();

  const allColumns: Record<ColumnName, Omit<GridViewColumn<VisitorFormGridRow>, 'propertyName'>> = {
    FullName: { header: t('visitorForms.fields.fullName'), sortable: true, filterOperator: 'like' },
    BuildingTitle: { header: t('visitorForms.fields.building'), sortable: true, filter: buildingFilter },
    PlaceTitle: {
      header: t('visitorForms.fields.place'), sortable: true, filter: placeFilter,
      render: (row) => visitorPlaceTitle(t, Boolean(row.BuildingUnitId), row.PlaceTitle),
    },
    StartDateTime: { dataType: 'dateTime', header: t('visitorForms.fields.startDateTime'), sortable: true, filter: { type: 'dateTimeRange' } },
    EndDateTime: { dataType: 'dateTime', header: t('visitorForms.fields.endDateTime'), sortable: true, filter: { type: 'dateTimeRange' } },
    IsRecurring: {
      header: t('visitorForms.fields.recurrence'), sortable: true,
      filter: { type: 'select', options: [{ value: 'true', label: t('visitorForms.recurring') }, { value: 'false', label: t('visitorForms.once') }] },
      render: (row) => (row.IsRecurring ? visitorRecurrenceText(t, language, row.RecurringWeekDays, row.RecurringStartTime, row.RecurringEndTime) : '—'),
    },
    Status: {
      header: t('visitorForms.fields.status'), sortable: true,
      filter: { type: 'multiSelect', options: VISITOR_FORM_STATUSES.map((status) => ({ value: String(status), label: t(`visitorForms.statuses.${status}`) })) },
      render: (row) => <VisitorFormStatusBadge status={row.Status} />,
    },
    IdentificationType: {
      header: t('visitorForms.fields.identificationType'), sortable: true,
      filter: {
        type: 'multiSelect',
        options: VISITOR_IDENTIFICATION_TYPES.map((type) => ({ value: String(type), label: t(`visitorSettings.identificationTypes.${type}`) })),
      },
      render: (row) => t(`visitorSettings.identificationTypes.${row.IdentificationType}`),
    },
    IdentificationCardValue: {
      header: t('visitorForms.fields.cardNumber'), filterOperator: 'like', render: (row) => (row.IdentificationCardValue ? <bdi dir="ltr">{row.IdentificationCardValue}</bdi> : '—'),
    },
    IsCardReturned: {
      header: t('visitorForms.fields.cardState'), sortable: true,
      filter: { type: 'select', options: [{ value: 'false', label: t('visitorForms.cardStates.notReturned') }, { value: 'true', label: t('visitorForms.cardStates.returned') }] },
      // An empty value of a grid comes as an empty text.
      render: (row) => (row.IsCardReturned === true ? t('visitorForms.cardStates.returned') : row.IsCardReturned === false
        ? <span className="inline-flex items-center whitespace-nowrap rounded-md bg-warning-subtle px-2 py-0.5 text-xs font-medium text-warning">{t('visitorForms.cardStates.notReturned')}</span>
        : '—'),
    },
    CarPlates: { header: t('visitorForms.fields.cars'), filterOperator: 'like', render: (row) => visitorCarPlatesText(t, row.CarPlates) },
    ParkPlaceGroupTitle: {
      header: t('visitorForms.fields.parkPlaceGroup'), sortable: true, filter: parkPlaceGroupFilter, render: (row) => row.ParkPlaceGroupTitle || '—',
    },
    MobileNumber: { header: t('visitorForms.fields.mobileNumber'), filterOperator: 'like', render: (row) => row.MobileNumber || '—' },
    ResidentPersonFullName: {
      header: t('visitorForms.fields.resident'), sortable: true, filterOperator: 'like', render: (row) => row.ResidentPersonFullName || '—',
    },
    InsertedByPersonFullName: {
      header: t('visitorForms.fields.insertedBy'), sortable: true, filterOperator: 'like',
      render: (row) => row.InsertedByPersonFullName || row.InsertedByUsername || '—',
    },
    ReviewedAt: {
      dataType: 'dateTime', header: t('visitorForms.fields.reviewedAt'), sortable: true, filter: { type: 'dateTimeRange' },
      render: (row) => formatDateTime(row.ReviewedAt),
    },
    ReviewedByPersonFullName: { header: t('visitorForms.fields.reviewedBy'), render: (row) => row.ReviewedByPersonFullName || row.ReviewedByUsername || '—' },
    RejectReason: { header: t('visitorForms.fields.rejectReason'), render: (row) => row.RejectReason || '—' },
    Description: { header: t('visitorForms.fields.description'), filterOperator: 'like', render: (row) => row.Description || '—' },
  };

  return (
    <GridView<VisitorFormGridRow>
      {...grid}
      rowKey={(row) => row.Id}
      defaultSort={[{ propertyName: 'StartDateTime', direction: 'desc' }]}
      columns={columns.filter((name) => hasParking || !CAR_COLUMNS.includes(name)).map((propertyName) => ({ propertyName, ...allColumns[propertyName] }))}
    />
  );
}

import type { TFunction } from 'i18next';
import type { GridViewColumn } from '../types/gridView';
import type { PersonFullInfoWithDeviceGridRow } from '../types/person';
import { personGridColumns } from './personGrid';

type DeviceColumn = GridViewColumn<PersonFullInfoWithDeviceGridRow>;

export function personDeviceGridColumns(t: TFunction): DeviceColumn[] {
  const label = (name: string) => t(`locations.people.columns.${name}`);
  const text = (propertyName: string, header: string): DeviceColumn =>
    ({ propertyName, header, sortable: true, filterOperator: 'like' });
  const date = (propertyName: string, header: string): DeviceColumn =>
    ({ propertyName, header, sortable: true, filter: { type: 'dateRange' }, className: 'whitespace-nowrap tabular-nums' });
  const yesNo = (propertyName: string, header: string): DeviceColumn => ({
    propertyName, header, sortable: true,
    filter: { type: 'select', options: [
      { value: '1', label: t('persons.detail.yes') },
      { value: '0', label: t('persons.detail.no') },
    ] },
    render: (row) => {
      const value = row[propertyName];
      if (value === true || value === 1) return t('persons.detail.yes');
      if (value === false || value === 0) return t('persons.detail.no');
      return '—';
    },
  });
  const collection = (propertyName: string): DeviceColumn => ({
    propertyName, header: label(propertyName),
    render: (row) => Array.isArray(row[propertyName]) ? (row[propertyName] as unknown[]).length : '—',
    className: 'tabular-nums',
  });

  return [
    ...personGridColumns(t),
    yesNo('IsActive', t('persons.fields.isActive')),
    { propertyName: 'FingerPrintCount', header: label('FingerPrintCount'), sortable: true, filter: { type: 'numberRange' } },
    yesNo('HasFace', label('HasFace')),
    yesNo('HasVisible', label('HasVisible')),
    yesNo('HasPalm', label('HasPalm')),
    yesNo('HasIris', label('HasIris')),
    yesNo('HasPersonalImage', label('HasPersonalImage')),
    text('CellPhoneNumber', t('persons.fields.cellPhoneNumber')),
    text('FixedTel', t('persons.detail.fixedTel')),
    text('Email', t('persons.fields.email')),
    text('Address', t('persons.detail.address')),
    text('FatherName', t('persons.detail.fatherName')),
    {
      propertyName: 'Gender', header: t('persons.fields.gender'), sortable: true,
      filter: { type: 'select', options: ['1', '2'].map((value) => ({ value, label: t(`persons.genders.${value}`) })) },
      render: ({ Gender }) => Gender === 1 || Gender === 2 ? t(`persons.genders.${Gender}`) : String(Gender || '—'),
    },
    date('StartDate', t('persons.fields.startDate')),
    date('EndDate', t('persons.detail.endDate')),
    date('Birthday', t('persons.detail.birthday')),
    text('FieldOfStudyTitle', t('persons.detail.fieldOfStudy')),
    text('PositionTitle', t('persons.detail.position')),
    text('EmergencyContacts', t('persons.detail.emergencyContacts')),
    text('Description', t('persons.detail.description')),
    text('AdditionalDescription', t('persons.detail.additionalDescription')),
    text('InactiveDescription', label('InactiveDescription')),
    { propertyName: 'PersonType', header: t('persons.fields.personType'),
      render: ({ PersonType }) => typeof PersonType === 'number' ? t('persons.personTypeOption', { value: PersonType }) : String(PersonType || '—') },
    { propertyName: 'InsertedAt', header: label('InsertedAt'), sortable: true, className: 'whitespace-nowrap' },
    { propertyName: 'UpdatedAt', header: label('UpdatedAt'), sortable: true, className: 'whitespace-nowrap' },
    ...[
      'PersonTags', 'PersonTagsFullInfo', 'PersonAttachments', 'PersonLocations', 'PersonLocationsFullInfo',
      'ContractPersonLocations', 'ContractPersonLocationsFullInfo', 'PersonEnrollData', 'PersonEnrollDataFullInfo',
      'PersonTemplates', 'PersonCars', 'PersonCarsFullInfo',
    ].map(collection),
  ];
}

import type { TFunction } from 'i18next';
import type { GridViewColumn } from '../types/gridView';
import type { PersonSummary } from '../types/person';

export interface PersonGridRow {
  Id: string;
  PersonNumberOnDevice: number;
  FirstName: string | null;
  LastName: string | null;
  NationalId: string | null;
  OtherUniqueIdentificationCode: string | null;
}

export const personGridSort = [{ propertyName: 'PersonNumberOnDevice', direction: 'asc' }] as const;

export function toPersonGridRow(person: PersonSummary): PersonGridRow {
  return {
    Id: person.id,
    PersonNumberOnDevice: person.personNumberOnDevice,
    FirstName: person.firstName,
    LastName: person.lastName,
    NationalId: person.nationalId,
    OtherUniqueIdentificationCode: person.otherUniqueIdentificationCode,
  };
}

export function personGridColumns(t: TFunction): GridViewColumn<PersonGridRow>[] {
  return [
    { propertyName: 'PersonNumberOnDevice', header: t('persons.columns.personNumber'), sortable: true, filter: { type: 'numberRange' }, className: 'tabular-nums' },
    { propertyName: 'FirstName', header: t('persons.fields.firstName'), sortable: true, filterOperator: 'like', className: 'font-semibold' },
    { propertyName: 'LastName', header: t('persons.fields.lastName'), sortable: true, filterOperator: 'like', className: 'font-semibold' },
    { propertyName: 'NationalId', header: t('persons.columns.nationalId'), sortable: true, filterOperator: 'like', className: 'tabular-nums' },
    { propertyName: 'OtherUniqueIdentificationCode', header: t('persons.columns.otherId'), sortable: true, filterOperator: 'like' },
  ];
}

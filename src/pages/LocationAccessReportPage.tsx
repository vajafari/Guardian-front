import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchPersonsByFullName } from '../api/personService';
import { listLocations } from '../api/locationService';
import { getPersonLocationAccessReport } from '../api/personLocationAccessService';
import type { PersonSummary } from '../types/person';
import type { Location } from '../types/location';
import type { PersonLocationAccessFullInfo } from '../types/personLocationAccess';
import { Alert, Button, Card, FormItem, Spinner } from '../components/ui';
import { useDateFormat } from '../hooks/useDateFormat';

function personLabel(person: PersonSummary): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.personNumberOnDevice.toString();
}

export function LocationAccessReportPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [personId, setPersonId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [rows, setRows] = useState<PersonLocationAccessFullInfo[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    Promise.all([searchPersonsByFullName('', { itemsPerPage: 500 }), listLocations()]).then(([personsResult, locationsResult]) => {
      setPersons(personsResult);
      setLocations(locationsResult);
    });
  }, []);

  const runReport = async () => {
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await getPersonLocationAccessReport({
        personIds: personId ? [personId] : undefined,
        locationIds: locationId ? [locationId] : undefined,
      });
      setRows(result);
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card>
      <h1 className="mb-4">{t('locationAccessReport.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('locationAccessReport.fields.person')} htmlFor="locationAccessReportPerson">
          <select id="locationAccessReportPerson" className="input" value={personId} onChange={(event) => setPersonId(event.target.value)}>
            <option value="">—</option>
            {persons.map((person) => (
              <option key={person.id} value={person.id}>
                {personLabel(person)}
              </option>
            ))}
          </select>
        </FormItem>
        <FormItem label={t('locationAccessReport.fields.location')} htmlFor="locationAccessReportLocation">
          <select id="locationAccessReportLocation" className="input" value={locationId} onChange={(event) => setLocationId(event.target.value)}>
            <option value="">—</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.title}
              </option>
            ))}
          </select>
        </FormItem>
        <div className="flex items-end">
          <Button variant="solid" onClick={runReport} loading={isLoading}>
            {t('locationAccessReport.runButton')}
          </Button>
        </div>
      </div>

      {hasError && (
        <Alert type="danger" className="mb-4">
          {t('locationAccessReport.loadError')}
        </Alert>
      )}

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size={28} />
        </div>
      ) : rows === null ? (
        <p className="text-gray-500 dark:text-gray-400">{t('locationAccessReport.runHint')}</p>
      ) : rows.length === 0 ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('locationAccessReport.empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('locationAccessReport.fields.person')}</th>
                <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('locationAccessReport.fields.location')}</th>
                <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('locationAccessReport.fields.source')}</th>
                <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('locationAccessReport.fields.window')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                  <td className="py-2 px-3">{[row.firstName, row.lastName].filter(Boolean).join(' ') || row.personNumberOnDevice}</td>
                  <td className="py-2 px-3">{row.locationTitle}</td>
                  <td className="py-2 px-3">{t(`locationAccessReport.sources.${row.sourceType}`)}</td>
                  <td className="py-2 px-3">
                    {/* The contract's dates (SQL `date`); the other sources have none. */}
                    {row.contractStartDate || row.contractEndDate ? `${row.contractStartDate ? formatDate(row.contractStartDate) : ''} — ${row.contractEndDate ? formatDate(row.contractEndDate) : ''}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

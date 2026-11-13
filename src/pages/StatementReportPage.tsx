import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities, searchAccountingEntityBuildings } from '../api/finReferenceDataService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { searchActiveParties } from '../api/partyService';
import { getStatementSummary } from '../api/finReportService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity, FinAccountingEntityBuilding } from '../types/finReferenceData';
import type { BuildingUnit } from '../types/buildingUnit';
import type { BuildingSpace } from '../types/buildingSpace';
import type { PartyFullInfo } from '../types/party';
import type { StatementGridRow, StatementSummary } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';

type TargetType = 'party' | 'unit' | 'space';

export function StatementReportPage() {
  const { t } = useTranslation();

  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');

  const [targetType, setTargetType] = useState<TargetType>('party');
  const [parties, setParties] = useState<PartyFullInfo[]>([]);
  const [partyId, setPartyId] = useState('');

  const [buildings, setBuildings] = useState<FinAccountingEntityBuilding[]>([]);
  const [buildingId, setBuildingId] = useState('');
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);
  const [buildingUnitId, setBuildingUnitId] = useState('');
  const [buildingSpaceId, setBuildingSpaceId] = useState('');

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [summary, setSummary] = useState<StatementSummary | null>(null);
  const [summaryError, setSummaryError] = useState(false);

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
  }, []);

  useEffect(() => {
    setBuildings([]);
    setBuildingId('');
    setUnits([]);
    setSpaces([]);
    setBuildingUnitId('');
    setBuildingSpaceId('');
    setPartyId('');
    if (accountingEntityId) {
      searchAccountingEntityBuildings(accountingEntityId).then(setBuildings);
      searchActiveParties().then(setParties);
    }
  }, [accountingEntityId]);

  const handleTargetTypeChange = (newType: TargetType) => {
    setTargetType(newType);
    setPartyId('');
    setBuildingId('');
    setBuildingUnitId('');
    setBuildingSpaceId('');
    setUnits([]);
    setSpaces([]);
  };

  const handleBuildingChange = (newBuildingId: string) => {
    setBuildingId(newBuildingId);
    setBuildingUnitId('');
    setBuildingSpaceId('');
    setUnits([]);
    setSpaces([]);
    if (!newBuildingId) return;
    Promise.all([searchBuildingUnitsByBuilding(newBuildingId), searchBuildingSpaces({ buildingIds: [newBuildingId] })]).then(
      ([unitsResult, spacesResult]) => {
        setUnits(unitsResult);
        setSpaces(spacesResult);
      },
    );
  };

  const targetId = targetType === 'party' ? partyId : targetType === 'unit' ? buildingUnitId : buildingSpaceId;
  const isTargetReady = Boolean(accountingEntityId && targetId);

  const extraParams: Record<string, string> = {
    accountingEntityId,
    ...(targetType === 'party' ? { partyId } : {}),
    ...(targetType === 'unit' ? { buildingUnitId } : {}),
    ...(targetType === 'space' ? { buildingSpaceId } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };

  useEffect(() => {
    if (!isTargetReady) {
      setSummary(null);
      return;
    }
    setSummaryError(false);
    getStatementSummary(extraParams)
      .then(setSummary)
      .catch(() => setSummaryError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTargetReady, accountingEntityId, targetType, partyId, buildingUnitId, buildingSpaceId, dateFrom, dateTo]);

  const hasDepositRows = summary !== null && summary.depositHeldAmount !== 0;

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.statement.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="statementReportAccountingEntity">
          <select
            id="statementReportAccountingEntity"
            className="input"
            value={accountingEntityId}
            onChange={(event) => setAccountingEntityId(event.target.value)}
          >
            <option value="">—</option>
            {accountingEntities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.title}
              </option>
            ))}
          </select>
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="statementReportDateFrom">
          <input
            id="statementReportDateFrom"
            type="date"
            className="input"
            value={dateFrom}
            onChange={(event) => setDateFrom(event.target.value)}
          />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="statementReportDateTo">
          <input
            id="statementReportDateTo"
            type="date"
            className="input"
            value={dateTo}
            onChange={(event) => setDateTo(event.target.value)}
          />
        </FormItem>
      </div>

      {accountingEntityId && (
        <>
          <FormItem label={t('finReports.statement.fields.targetType')} htmlFor="statementReportTargetType">
            <div className="flex items-center gap-4 h-full">
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="statementReportTargetType" checked={targetType === 'party'} onChange={() => handleTargetTypeChange('party')} />
                {t('finReports.statement.targetTypes.party')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="statementReportTargetType" checked={targetType === 'unit'} onChange={() => handleTargetTypeChange('unit')} />
                {t('finReports.statement.targetTypes.unit')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="statementReportTargetType" checked={targetType === 'space'} onChange={() => handleTargetTypeChange('space')} />
                {t('finReports.statement.targetTypes.space')}
              </label>
            </div>
          </FormItem>

          <div className="grid grid-cols-2 gap-3 mb-4">
            {targetType === 'party' && (
              <FormItem label={t('finReports.statement.fields.party')} htmlFor="statementReportParty">
                <select id="statementReportParty" className="input" value={partyId} onChange={(event) => setPartyId(event.target.value)}>
                  <option value="">—</option>
                  {parties.map((party) => (
                    <option key={party.id} value={party.id}>
                      {party.displayName}
                    </option>
                  ))}
                </select>
              </FormItem>
            )}
            {(targetType === 'unit' || targetType === 'space') && (
              <>
                <FormItem label={t('finReports.statement.fields.building')} htmlFor="statementReportBuilding">
                  <select
                    id="statementReportBuilding"
                    className="input"
                    value={buildingId}
                    onChange={(event) => handleBuildingChange(event.target.value)}
                  >
                    <option value="">—</option>
                    {buildings.map((building) => (
                      <option key={building.buildingId} value={building.buildingId}>
                        {building.buildingTitle}
                      </option>
                    ))}
                  </select>
                </FormItem>
                {targetType === 'unit' ? (
                  <FormItem label={t('finReports.statement.fields.buildingUnit')} htmlFor="statementReportUnit">
                    <select
                      id="statementReportUnit"
                      className="input"
                      value={buildingUnitId}
                      onChange={(event) => setBuildingUnitId(event.target.value)}
                      disabled={!buildingId}
                    >
                      <option value="">—</option>
                      {units.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.title}
                        </option>
                      ))}
                    </select>
                  </FormItem>
                ) : (
                  <FormItem label={t('finReports.statement.fields.buildingSpace')} htmlFor="statementReportSpace">
                    <select
                      id="statementReportSpace"
                      className="input"
                      value={buildingSpaceId}
                      onChange={(event) => setBuildingSpaceId(event.target.value)}
                      disabled={!buildingId}
                    >
                      <option value="">—</option>
                      {spaces.map((space) => (
                        <option key={space.id} value={space.id}>
                          {space.spaceNumber}
                        </option>
                      ))}
                    </select>
                  </FormItem>
                )}
              </>
            )}
          </div>
        </>
      )}

      {isTargetReady && summary && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3 mb-4">
          {(
            [
              ['openAmount', summary.openAmount],
              ['overdueAmount', summary.overdueAmount],
              ['notDueAmount', summary.notDueAmount],
              ['creditAmount', summary.creditAmount],
              ['depositHeldAmount', summary.depositHeldAmount],
              ['pendingChequeAmount', summary.pendingChequeAmount],
            ] as const
          ).map(([key, value]) => (
            <div key={key} className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
              <div className="text-xs text-gray-500 dark:text-gray-400">{t(`finReports.statement.summary.${key}`)}</div>
              <div className="text-lg font-semibold mt-1">{value.toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}

      {isTargetReady && summary && summary.parties.length > 1 && (
        <div className="mb-4 text-sm">
          <div className="font-semibold mb-1">{t('finReports.statement.summary.partiesBreakdown')}</div>
          <ul className="space-y-1">
            {summary.parties.map((party) => (
              <li key={party.partyId} className="flex items-center justify-between text-gray-600 dark:text-gray-300">
                <span>{party.partyDisplayName}</span>
                <span>{party.openAmount.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {summaryError && <p className="text-red-500 mb-4">{t('finReports.loadError')}</p>}

      {isTargetReady ? (
        <GridView<StatementGridRow>
          dataUrl={FIN_REPORT_ENDPOINTS.statementGridView}
          rowKey={(row) => row.JournalLineId}
          emptyText={t('finReports.statement.empty')}
          extraParams={extraParams}
          columns={[
            {
              propertyName: 'EntryDate',
              header: t('finReports.statement.fields.entryDate'),
            },
            {
              propertyName: 'SourceDocumentNumber',
              header: t('finReports.statement.fields.sourceDocument'),
            },
            {
              propertyName: 'RowGroup',
              header: t('finReports.statement.fields.rowGroup'),
              render: (row) => t(`finReports.statement.rowGroups.${row.RowGroup}`),
            },
            {
              propertyName: 'Description',
              header: t('finReports.statement.fields.description'),
            },
            {
              propertyName: 'Debit',
              header: t('finReports.statement.fields.debit'),
              render: (row) => row.Debit.toLocaleString(),
            },
            {
              propertyName: 'Credit',
              header: t('finReports.statement.fields.credit'),
              render: (row) => row.Credit.toLocaleString(),
            },
            {
              propertyName: 'Balance',
              header: t('finReports.statement.fields.balance'),
              render: (row) => row.Balance.toLocaleString(),
            },
            ...(hasDepositRows
              ? [
                  {
                    propertyName: 'DepositBalance',
                    header: t('finReports.statement.fields.depositBalance'),
                    render: (row: StatementGridRow) => row.DepositBalance.toLocaleString(),
                  },
                ]
              : []),
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.statement.selectTarget')}</p>
      )}
    </Card>
  );
}

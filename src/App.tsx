import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { PersonsPage } from './pages/PersonsPage';
import { BuildingsPage } from './pages/BuildingsPage';
import { BuildingDetailPage } from './pages/BuildingDetailPage';
import { FloorDetailPage } from './pages/FloorDetailPage';
import { BuildingUnitsPage } from './pages/BuildingUnitsPage';
import { BuildingSpacesPage } from './pages/BuildingSpacesPage';
import { ContractsPage } from './pages/ContractsPage';
import { DevicesPage } from './pages/DevicesPage';
import { DoorsPage } from './pages/DoorsPage';
import { BoardDesignerPage } from './pages/BoardDesignerPage';
import { CamerasPage } from './pages/CamerasPage';
import { CameraMonitoringPage } from './pages/CameraMonitoringPage';
import { TrafficMonitoringPage } from './pages/TrafficMonitoringPage';
import { NetworkVideoRecordersPage } from './pages/NetworkVideoRecordersPage';
import { FieldOfStudiesPage } from './pages/FieldOfStudiesPage';
import { PositionsPage } from './pages/PositionsPage';
import { FinSetupPage } from './pages/FinSetupPage';
import { ChargeIssuesPage } from './pages/ChargeIssuesPage';
import { ChargeIssueDetailPage } from './pages/ChargeIssueDetailPage';
import { ChargePlansPage } from './pages/ChargePlansPage';
import { ChargePlanDetailPage } from './pages/ChargePlanDetailPage';
import { ServiceBillingTypesPage } from './pages/ServiceBillingTypesPage';
import { ServiceBillingsPage } from './pages/ServiceBillingsPage';
import { ServiceBillingDetailPage } from './pages/ServiceBillingDetailPage';
import { LateFeeRunsPage } from './pages/LateFeeRunsPage';
import { LateFeeRunDetailPage } from './pages/LateFeeRunDetailPage';
import { CashAccountsPage } from './pages/CashAccountsPage';
import { ReceiptsPage } from './pages/ReceiptsPage';
import { ReceiptDetailPage } from './pages/ReceiptDetailPage';
import { ChequesPage } from './pages/ChequesPage';
import { ChequeFatesPage } from './pages/ChequeFatesPage';
import { ChequeFateDetailPage } from './pages/ChequeFateDetailPage';
import { PartyPaymentsPage } from './pages/PartyPaymentsPage';
import { PartyPaymentDetailPage } from './pages/PartyPaymentDetailPage';
import { ExpenseInvoicesPage } from './pages/ExpenseInvoicesPage';
import { ExpenseInvoiceDetailPage } from './pages/ExpenseInvoiceDetailPage';
import { CashTransfersPage } from './pages/CashTransfersPage';
import { CashTransferDetailPage } from './pages/CashTransferDetailPage';
import { FundTransfersPage } from './pages/FundTransfersPage';
import { FundTransferDetailPage } from './pages/FundTransferDetailPage';
import { BuildingDepositsPage } from './pages/BuildingDepositsPage';
import { BuildingDepositDetailPage } from './pages/BuildingDepositDetailPage';
import { UnidentifiedDepositsPage } from './pages/UnidentifiedDepositsPage';
import { UnidentifiedDepositDetailPage } from './pages/UnidentifiedDepositDetailPage';
import { PayrollsPage } from './pages/PayrollsPage';
import { PayrollDetailPage } from './pages/PayrollDetailPage';
import { ForgivenessesPage } from './pages/ForgivenessesPage';
import { ForgivenessDetailPage } from './pages/ForgivenessDetailPage';
import { DebtorsReportPage } from './pages/DebtorsReportPage';
import { StatementReportPage } from './pages/StatementReportPage';
import { ExpensesByGroupReportPage } from './pages/ExpensesByGroupReportPage';
import { BudgetReportPage } from './pages/BudgetReportPage';
import { SpaceProfitReportPage } from './pages/SpaceProfitReportPage';
import { FundsAndCashReportPage } from './pages/FundsAndCashReportPage';
import { ChequesReportPage } from './pages/ChequesReportPage';
import { PartyLedgerReportPage } from './pages/PartyLedgerReportPage';
import { TrialBalanceReportPage } from './pages/TrialBalanceReportPage';
import { LedgerReportPage } from './pages/LedgerReportPage';
import { AnnualReportPage } from './pages/AnnualReportPage';
import { JournalEntriesPage } from './pages/JournalEntriesPage';
import { JournalEntryDetailPage } from './pages/JournalEntryDetailPage';
import { CalendarTemplatesPage } from './pages/CalendarTemplatesPage';
import { CalendarsPage } from './pages/CalendarsPage';
import { AccessLevelsPage } from './pages/AccessLevelsPage';
import { AccessGroupsPage } from './pages/AccessGroupsPage';
import { TempAccessPersonsPage } from './pages/TempAccessPersonsPage';
import { ReservationsPage } from './pages/ReservationsPage';
import { MembershipsPage } from './pages/MembershipsPage';
import { SpaceRsvSettingsPage } from './pages/SpaceRsvSettingsPage';
import { MyReservationsPage } from './pages/MyReservationsPage';
import { MyNotificationSettingsPage } from './pages/MyNotificationSettingsPage';
import { MyNotificationsPage } from './pages/MyNotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { MyMembershipsPage } from './pages/MyMembershipsPage';
import { SurveysPage } from './pages/SurveysPage';
import { EditSurveyPage } from './pages/EditSurveyPage';
import { SurveyParticipantsPage } from './pages/SurveyParticipantsPage';
import { SurveyStatisticsPage } from './pages/SurveyStatisticsPage';
import { MyVisitorFormsPage } from './pages/MyVisitorFormsPage';
import { MySurveysPage } from './pages/MySurveysPage';
import { MySurveyAnswerPage } from './pages/MySurveyAnswerPage';
import { MySurveyResultPage } from './pages/MySurveyResultPage';
import { MyStatementReportPage } from './pages/MyStatementReportPage';
import { ParkingsPage } from './pages/ParkingsPage';
import { ParkPlaceGroupsPage } from './pages/ParkPlaceGroupsPage';
import { CarsPage } from './pages/CarsPage';
import { AttendancePage } from './pages/AttendancePage';
import { InvalidAttendancePage } from './pages/InvalidAttendancePage';
import { ParkingAttendancePage } from './pages/ParkingAttendancePage';
import { CarsInParkingPage } from './pages/CarsInParkingPage';
import { DeviceLogReportPage } from './pages/DeviceLogReportPage';
import { DoorAccessReportPage } from './pages/DoorAccessReportPage';
import { DeviceDetailPage } from './pages/DeviceDetailPage';
import { ElevatorsPage } from './pages/ElevatorsPage';
import { ElevatorDetailPage } from './pages/ElevatorDetailPage';
import { EditPersonPage } from './pages/EditPersonPage';
import { ContractorsPage } from './pages/ContractorsPage';
import { ContractorDetailPage } from './pages/ContractorDetailPage';
import { UserGroupsPage } from './pages/UserGroupsPage';
import { UsersPage } from './pages/UsersPage';
import { VisitorFormApprovalsPage } from './pages/VisitorFormApprovalsPage';
import { VisitorFormsPage } from './pages/VisitorFormsPage';
import { VisitorSettingsPage } from './pages/VisitorSettingsPage';
import { ApplicationInfoPage } from './pages/ApplicationInfoPage';
import { ApplicationInfoProvider } from './context/ApplicationInfoProvider';
import { DashboardLayout } from './components/DashboardLayout';
import { useSyncDocumentDirection } from './hooks/useSyncDocumentDirection';
import { ConfigProvider } from './components/ui';
import { useTheme } from './context/ThemeContext';

function App() {
  useSyncDocumentDirection();
  const { i18n } = useTranslation();
  const { theme } = useTheme();
  const language = i18n.resolvedLanguage ?? 'en';

  return (
    <ConfigProvider
      value={{
        mode: theme,
        locale: language,
        controlSize: 'md',
        direction: i18n.dir(language),
      }}
    >
      <ApplicationInfoProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/persons" element={<PersonsPage />} />
                <Route path="/buildings" element={<BuildingsPage />} />
                <Route path="/buildings/:id" element={<BuildingDetailPage />} />
                <Route path="/floors/:id" element={<FloorDetailPage />} />
                <Route path="/building-units" element={<BuildingUnitsPage />} />
                <Route path="/building-spaces" element={<BuildingSpacesPage />} />
                <Route path="/contracts" element={<ContractsPage />} />
                <Route path="/devices" element={<DevicesPage />} />
                <Route path="/devices/board-designer/:boardId?" element={<BoardDesignerPage />} />
                <Route path="/devices/:id" element={<DeviceDetailPage />} />
                <Route path="/doors" element={<DoorsPage />} />
                <Route path="/cameras" element={<CamerasPage />} />
                <Route path="/camera-monitoring" element={<CameraMonitoringPage />} />
                <Route path="/traffic-monitoring" element={<TrafficMonitoringPage />} />
                <Route path="/network-video-recorders" element={<NetworkVideoRecordersPage />} />
                <Route path="/field-of-studies" element={<FieldOfStudiesPage />} />
                <Route path="/positions" element={<PositionsPage />} />
                <Route path="/fin-setup" element={<FinSetupPage />} />
                <Route path="/fin/charge-issues" element={<ChargeIssuesPage />} />
                <Route path="/fin/charge-issues/:id" element={<ChargeIssueDetailPage />} />
                <Route path="/fin/charge-plans" element={<ChargePlansPage />} />
                <Route path="/fin/charge-plans/:id" element={<ChargePlanDetailPage />} />
                <Route path="/fin/service-billing-types" element={<ServiceBillingTypesPage />} />
                <Route path="/fin/service-billings" element={<ServiceBillingsPage />} />
                <Route path="/fin/service-billings/:id" element={<ServiceBillingDetailPage />} />
                <Route path="/fin/late-fee-runs" element={<LateFeeRunsPage />} />
                <Route path="/fin/late-fee-runs/:id" element={<LateFeeRunDetailPage />} />
                <Route path="/fin/cash-accounts" element={<CashAccountsPage />} />
                <Route path="/fin/receipts" element={<ReceiptsPage />} />
                <Route path="/fin/receipts/:id" element={<ReceiptDetailPage />} />
                <Route path="/fin/cheques" element={<ChequesPage />} />
                <Route path="/fin/cheque-fates" element={<ChequeFatesPage />} />
                <Route path="/fin/cheque-fates/:id" element={<ChequeFateDetailPage />} />
                <Route path="/fin/party-payments" element={<PartyPaymentsPage />} />
                <Route path="/fin/party-payments/:id" element={<PartyPaymentDetailPage />} />
                <Route path="/fin/expense-invoices" element={<ExpenseInvoicesPage />} />
                <Route path="/fin/expense-invoices/:id" element={<ExpenseInvoiceDetailPage />} />
                <Route path="/fin/cash-transfers" element={<CashTransfersPage />} />
                <Route path="/fin/cash-transfers/:id" element={<CashTransferDetailPage />} />
                <Route path="/fin/fund-transfers" element={<FundTransfersPage />} />
                <Route path="/fin/fund-transfers/:id" element={<FundTransferDetailPage />} />
                <Route path="/fin/building-deposits" element={<BuildingDepositsPage />} />
                <Route path="/fin/building-deposits/:id" element={<BuildingDepositDetailPage />} />
                <Route path="/fin/unidentified-deposits" element={<UnidentifiedDepositsPage />} />
                <Route path="/fin/unidentified-deposits/:id" element={<UnidentifiedDepositDetailPage />} />
                <Route path="/fin/payrolls" element={<PayrollsPage />} />
                <Route path="/fin/payrolls/:id" element={<PayrollDetailPage />} />
                <Route path="/fin/forgivenesses" element={<ForgivenessesPage />} />
                <Route path="/fin/forgivenesses/:id" element={<ForgivenessDetailPage />} />
                <Route path="/fin/reports/debtors" element={<DebtorsReportPage />} />
                <Route path="/fin/reports/statement" element={<StatementReportPage />} />
                <Route path="/fin/reports/expenses-by-group" element={<ExpensesByGroupReportPage />} />
                <Route path="/fin/reports/budget" element={<BudgetReportPage />} />
                <Route path="/fin/reports/space-profit" element={<SpaceProfitReportPage />} />
                <Route path="/fin/reports/funds-and-cash" element={<FundsAndCashReportPage />} />
                <Route path="/fin/reports/cheques" element={<ChequesReportPage />} />
                <Route path="/fin/reports/party-ledger" element={<PartyLedgerReportPage />} />
                <Route path="/fin/reports/trial-balance" element={<TrialBalanceReportPage />} />
                <Route path="/fin/reports/ledger" element={<LedgerReportPage />} />
                <Route path="/fin/reports/annual" element={<AnnualReportPage />} />
                <Route path="/fin/journal-entries" element={<JournalEntriesPage />} />
                <Route path="/fin/journal-entries/:id" element={<JournalEntryDetailPage />} />
                <Route path="/calendar-templates" element={<CalendarTemplatesPage />} />
                <Route path="/calendars" element={<CalendarsPage />} />
                <Route path="/access-levels" element={<AccessLevelsPage />} />
                <Route path="/access-groups" element={<AccessGroupsPage />} />
                <Route path="/temp-access-persons" element={<TempAccessPersonsPage />} />
                <Route path="/reservations" element={<ReservationsPage />} />
                <Route path="/memberships" element={<MembershipsPage />} />
                <Route path="/reservation-settings" element={<SpaceRsvSettingsPage key="reservation" kind="reservation" />} />
                <Route path="/membership-settings" element={<SpaceRsvSettingsPage key="membership" kind="membership" />} />
                <Route path="/my-reservations" element={<MyReservationsPage />} />
                <Route path="/my-notifications" element={<MyNotificationsPage />} />
                <Route path="/my-notification-settings" element={<MyNotificationSettingsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                {/* The address of the notification rules before the settings page had other tabs. */}
                <Route path="/settings/notifications" element={<Navigate to="/settings?tab=rules" replace />} />
                <Route path="/my-memberships" element={<MyMembershipsPage />} />
                <Route path="/visitor-forms" element={<VisitorFormsPage />} />
                <Route path="/visitor-form-approvals" element={<VisitorFormApprovalsPage />} />
                <Route path="/visitor-settings" element={<VisitorSettingsPage />} />
                <Route path="/my-visitor-forms" element={<MyVisitorFormsPage />} />
                <Route path="/surveys" element={<SurveysPage />} />
                <Route path="/surveys/new" element={<EditSurveyPage />} />
                <Route path="/surveys/:id/edit" element={<EditSurveyPage />} />
                <Route path="/surveys/:id/participants" element={<SurveyParticipantsPage />} />
                <Route path="/surveys/:id/statistics" element={<SurveyStatisticsPage />} />
                <Route path="/my-surveys" element={<MySurveysPage />} />
                <Route path="/my-surveys/:surveyId/result" element={<MySurveyResultPage />} />
                <Route path="/my-surveys/:surveyId/:placeId" element={<MySurveyAnswerPage />} />
                <Route path="/fin/reports/my-statement" element={<MyStatementReportPage />} />
                <Route path="/elevators" element={<ElevatorsPage />} />
                <Route path="/elevators/:id" element={<ElevatorDetailPage />} />
                {/* No separate person preview: old links open the person's form. A new person uses the same form; the keys make
                    it a fresh page when a new person's form goes on as its edit page. */}
                <Route path="/persons/new" element={<EditPersonPage key="new" />} />
                <Route path="/persons/:id" element={<Navigate to="edit" replace />} />
                <Route path="/persons/:id/edit" element={<EditPersonPage key="edit" />} />
                <Route path="/contractors" element={<ContractorsPage />} />
                <Route path="/contractors/:id" element={<ContractorDetailPage />} />
                <Route path="/parkings" element={<ParkingsPage />} />
                <Route path="/park-place-groups" element={<ParkPlaceGroupsPage />} />
                <Route path="/cars" element={<CarsPage />} />
                <Route path="/attendance" element={<AttendancePage />} />
                <Route path="/attendance/invalid" element={<InvalidAttendancePage />} />
                <Route path="/attendance/parking" element={<ParkingAttendancePage />} />
                <Route path="/attendance/cars-in-parking" element={<CarsInParkingPage />} />
                <Route path="/door-access-report" element={<DoorAccessReportPage />} />
                <Route path="/device-log-report" element={<DeviceLogReportPage />} />
                <Route path="/user-groups" element={<UserGroupsPage />} />
                <Route path="/users" element={<UsersPage />} />
                {/* Open to every signed-in user (no menu rule); reached from the footer's copyright text. */}
                <Route path="/about" element={<ApplicationInfoPage />} />
              </Route>
            </Route>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AuthProvider>
      </ApplicationInfoProvider>
    </ConfigProvider>
  );
}

export default App;

import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  HiOutlineViewGrid,
  HiOutlineUsers,
  HiOutlineOfficeBuilding,
  HiOutlineBriefcase,
  HiOutlineLocationMarker,
  HiOutlineUserGroup,
  HiOutlineKey,
  HiOutlineDocumentReport,
  HiOutlineCog,
  HiOutlineCube,
  HiOutlineClipboardList,
  HiOutlineServer,
  HiOutlineSwitchVertical,
  HiOutlineVideoCamera,
  HiOutlineAcademicCap,
  HiOutlineIdentification,
  HiOutlineArchive,
  HiOutlineCurrencyDollar,
  HiOutlineCalculator,
  HiOutlineAdjustments,
  HiOutlineTicket,
  HiOutlineReceiptTax,
  HiOutlineClock,
  HiOutlineCreditCard,
  HiOutlineCash,
  HiOutlineDocumentText,
  HiOutlineSwitchHorizontal,
  HiOutlineScale,
  HiOutlineShoppingCart,
  HiOutlineRefresh,
  HiOutlineTrendingUp,
  HiOutlineShieldCheck,
  HiOutlineQuestionMarkCircle,
  HiOutlineUserCircle,
  HiOutlineGift,
  HiOutlineChartPie,
  HiOutlineChartBar,
  HiOutlineChartSquareBar,
  HiOutlineLibrary,
  HiOutlineDocumentDuplicate,
  HiOutlineBookOpen,
  HiOutlineHome,
  HiOutlineMap,
  HiOutlineTruck,
  HiOutlineEye,
  HiOutlineTemplate,
  HiOutlineCalendar,
  HiOutlineLockClosed,
  HiOutlineChip,
  HiOutlineLightningBolt,
  HiOutlineWifi,
  HiOutlineCollection,
  HiOutlineExclamationCircle,
  HiOutlineClipboardCheck,
  HiOutlineViewBoards,
  HiOutlineFingerPrint,
} from 'react-icons/hi';
import { Menu, MenuItem } from './ui';
import { menuCodesForPath } from '../data/menuAccess';
import { useMenuAccess } from '../context/useMenuAccess';

type MenuLeaf = { key: string; icon: (typeof HiOutlineViewGrid); path: string | null };

const STANDALONE_ITEMS: MenuLeaf[] = [{ key: 'dashboard', icon: HiOutlineViewGrid, path: '/dashboard' }];

const MENU_GROUPS: Array<{ key: string; icon: typeof HiOutlineViewGrid; items: MenuLeaf[] }> = [
  {
    key: 'personnelGroup',
    icon: HiOutlineUsers,
    items: [
      { key: 'persons', icon: HiOutlineUsers, path: '/persons' },
      { key: 'fieldOfStudies', icon: HiOutlineAcademicCap, path: '/field-of-studies' },
      { key: 'positions', icon: HiOutlineIdentification, path: '/positions' },
    ],
  },
  {
    key: 'propertyGroup',
    icon: HiOutlineOfficeBuilding,
    items: [
      { key: 'buildings', icon: HiOutlineOfficeBuilding, path: '/buildings' },
      { key: 'buildingSpaces', icon: HiOutlineCube, path: '/building-spaces' },
      { key: 'contracts', icon: HiOutlineClipboardList, path: '/contracts' },
      { key: 'contractors', icon: HiOutlineBriefcase, path: '/contractors' },
    ],
  },
  {
    key: 'hardwareGroup',
    icon: HiOutlineServer,
    items: [
      { key: 'devices', icon: HiOutlineServer, path: '/devices' },
      { key: 'cameras', icon: HiOutlineVideoCamera, path: '/cameras' },
      { key: 'cabinetRooms', icon: HiOutlineArchive, path: '/cabinet-rooms' },
      { key: 'elevators', icon: HiOutlineSwitchVertical, path: '/elevators' },
      { key: 'locations', icon: HiOutlineLocationMarker, path: '/locations' },
      { key: 'calendarTemplates', icon: HiOutlineTemplate, path: '/calendar-templates' },
      { key: 'calendars', icon: HiOutlineCalendar, path: '/calendars' },
      { key: 'accessLevels', icon: HiOutlineLockClosed, path: '/access-levels' },
      { key: 'ioPorts', icon: HiOutlineChip, path: '/io-ports' },
      { key: 'relays', icon: HiOutlineLightningBolt, path: '/relays' },
      { key: 'wiegands', icon: HiOutlineWifi, path: '/wiegands' },
      { key: 'accessGroups', icon: HiOutlineCollection, path: '/access-groups' },
      { key: 'easyAccessPersons', icon: HiOutlineFingerPrint, path: '/easy-access-persons' },
      { key: 'easyAccessCars', icon: HiOutlineClock, path: '/easy-access-cars' },
    ],
  },
  {
    key: 'reservationGroup',
    icon: HiOutlineCalendar,
    items: [
      { key: 'reservations', icon: HiOutlineClipboardCheck, path: '/reservations' },
      { key: 'memberships', icon: HiOutlineIdentification, path: '/memberships' },
      { key: 'myReservations', icon: HiOutlineTicket, path: '/my-reservations' },
      { key: 'myMemberships', icon: HiOutlineUserCircle, path: '/my-memberships' },
    ],
  },
  {
    key: 'parkingGroup',
    icon: HiOutlineMap,
    items: [
      { key: 'parkings', icon: HiOutlineMap, path: '/parkings' },
      { key: 'parkPlaceGroups', icon: HiOutlineViewBoards, path: '/park-place-groups' },
      { key: 'cars', icon: HiOutlineTruck, path: '/cars' },
    ],
  },
  {
    key: 'accessReportsGroup',
    icon: HiOutlineEye,
    items: [
      { key: 'attendance', icon: HiOutlineCalendar, path: '/attendance' },
      { key: 'invalidAttendance', icon: HiOutlineExclamationCircle, path: '/attendance/invalid' },
      { key: 'parkingAttendance', icon: HiOutlineMap, path: '/attendance/parking' },
      { key: 'carsInParking', icon: HiOutlineTruck, path: '/attendance/cars-in-parking' },
      { key: 'locationAccessReport', icon: HiOutlineClipboardCheck, path: '/location-access-report' },
    ],
  },
  {
    key: 'finGroup',
    icon: HiOutlineCurrencyDollar,
    items: [
      { key: 'finSetup', icon: HiOutlineCurrencyDollar, path: '/fin-setup' },
      { key: 'chargePlans', icon: HiOutlineAdjustments, path: '/fin/charge-plans' },
      { key: 'serviceBillingTypes', icon: HiOutlineTicket, path: '/fin/service-billing-types' },
      { key: 'chargeIssues', icon: HiOutlineCalculator, path: '/fin/charge-issues' },
      { key: 'serviceBillings', icon: HiOutlineReceiptTax, path: '/fin/service-billings' },
      { key: 'lateFeeRuns', icon: HiOutlineClock, path: '/fin/late-fee-runs' },
      { key: 'cashAccounts', icon: HiOutlineCreditCard, path: '/fin/cash-accounts' },
      { key: 'cashTransfers', icon: HiOutlineRefresh, path: '/fin/cash-transfers' },
      { key: 'fundTransfers', icon: HiOutlineTrendingUp, path: '/fin/fund-transfers' },
      { key: 'receipts', icon: HiOutlineCash, path: '/fin/receipts' },
      { key: 'buildingDeposits', icon: HiOutlineShieldCheck, path: '/fin/building-deposits' },
      { key: 'unidentifiedDeposits', icon: HiOutlineQuestionMarkCircle, path: '/fin/unidentified-deposits' },
      { key: 'forgivenesses', icon: HiOutlineGift, path: '/fin/forgivenesses' },
      { key: 'cheques', icon: HiOutlineDocumentText, path: '/fin/cheques' },
      { key: 'chequeFates', icon: HiOutlineSwitchHorizontal, path: '/fin/cheque-fates' },
      { key: 'partyPayments', icon: HiOutlineScale, path: '/fin/party-payments' },
      { key: 'expenseInvoices', icon: HiOutlineShoppingCart, path: '/fin/expense-invoices' },
      { key: 'payrolls', icon: HiOutlineUserCircle, path: '/fin/payrolls' },
      { key: 'journalEntries', icon: HiOutlineClipboardList, path: '/fin/journal-entries' },
    ],
  },
  {
    key: 'reportsGroup',
    icon: HiOutlineDocumentReport,
    items: [
      { key: 'debtorsReport', icon: HiOutlineDocumentReport, path: '/fin/reports/debtors' },
      { key: 'statementReport', icon: HiOutlineDocumentReport, path: '/fin/reports/statement' },
      { key: 'myStatementReport', icon: HiOutlineHome, path: '/fin/reports/my-statement' },
      { key: 'expensesByGroupReport', icon: HiOutlineChartPie, path: '/fin/reports/expenses-by-group' },
      { key: 'budgetReport', icon: HiOutlineChartBar, path: '/fin/reports/budget' },
      { key: 'spaceProfitReport', icon: HiOutlineChartSquareBar, path: '/fin/reports/space-profit' },
      { key: 'fundsAndCashReport', icon: HiOutlineLibrary, path: '/fin/reports/funds-and-cash' },
      { key: 'chequesReport', icon: HiOutlineDocumentDuplicate, path: '/fin/reports/cheques' },
      { key: 'partyLedgerReport', icon: HiOutlineBookOpen, path: '/fin/reports/party-ledger' },
      { key: 'trialBalanceReport', icon: HiOutlineDocumentReport, path: '/fin/reports/trial-balance' },
      { key: 'ledgerReport', icon: HiOutlineBookOpen, path: '/fin/reports/ledger' },
      { key: 'annualReport', icon: HiOutlineDocumentReport, path: '/fin/reports/annual' },
    ],
  },
  {
    key: 'accessGroup',
    icon: HiOutlineKey,
    items: [
      { key: 'userGroups', icon: HiOutlineUserGroup, path: '/user-groups' },
      { key: 'users', icon: HiOutlineKey, path: '/users' },
    ],
  },
];

const TRAILING_ITEMS: MenuLeaf[] = [
  { key: 'settings', icon: HiOutlineCog, path: null },
];

const ALL_LEAVES: MenuLeaf[] = [...STANDALONE_ITEMS, ...MENU_GROUPS.flatMap((group) => group.items), ...TRAILING_ITEMS];

const SIDE_NAV_WIDTH = 200;

export function SideMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { canAccess } = useMenuAccess();

  const isVisible = (item: MenuLeaf) => item.path === null || canAccess(menuCodesForPath(item.path));
  const visibleGroups = MENU_GROUPS.map((group) => ({ ...group, items: group.items.filter(isVisible) })).filter((group) => group.items.length > 0);

  const activeKey = ALL_LEAVES.find((item) => item.path === location.pathname)?.key ?? 'dashboard';
  const activeGroup = visibleGroups.find((group) => group.items.some((item) => item.key === activeKey));

  const handleSelect = (key: string) => {
    const item = ALL_LEAVES.find((menuItem) => menuItem.key === key);
    if (item?.path) {
      navigate(item.path);
    }
  };

  return (
    <div
      className="flex flex-col flex-shrink-0 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700"
      style={{ width: SIDE_NAV_WIDTH, minWidth: SIDE_NAV_WIDTH }}
    >
      <div className="p-3">
        <Menu
          defaultExpandedKeys={activeGroup ? [activeGroup.key] : []}
          defaultCollapseActiveKeys={activeGroup ? [activeGroup.key] : []}
        >
          <Menu.MenuGroup label={t('menu.groupTitle')}>
            {STANDALONE_ITEMS.map(({ key, icon: Icon }) => (
              <MenuItem key={key} eventKey={key} isActive={key === activeKey} onSelect={handleSelect}>
                <Icon className="text-xl" />
                <span>{t(`menu.${key}`)}</span>
              </MenuItem>
            ))}

            {visibleGroups.map((group) => (
              <Menu.MenuCollapse
                key={group.key}
                eventKey={group.key}
                active={group.key === activeGroup?.key}
                label={
                  <span className="flex items-center gap-2">
                    <group.icon className="text-xl" />
                    <span>{t(`menu.${group.key}`)}</span>
                  </span>
                }
              >
                {group.items.map(({ key, icon: Icon }) => (
                  <MenuItem key={key} eventKey={key} isActive={key === activeKey} onSelect={handleSelect}>
                    <Icon className="text-xl" />
                    <span>{t(`menu.${key}`)}</span>
                  </MenuItem>
                ))}
              </Menu.MenuCollapse>
            ))}

            {TRAILING_ITEMS.map(({ key, icon: Icon }) => (
              <MenuItem key={key} eventKey={key} isActive={key === activeKey} onSelect={handleSelect}>
                <Icon className="text-xl" />
                <span>{t(`menu.${key}`)}</span>
              </MenuItem>
            ))}
          </Menu.MenuGroup>
        </Menu>
      </div>
    </div>
  );
}

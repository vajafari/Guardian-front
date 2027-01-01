import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  HiOutlineViewGrid,
  HiOutlineDatabase,
  HiOutlineUsers,
  HiOutlineOfficeBuilding,
  HiOutlineBriefcase,
  HiOutlineUserGroup,
  HiOutlineKey,
  HiOutlineDocumentReport,
  HiOutlineCog,
  HiOutlineCube,
  HiOutlineClipboardList,
  HiOutlineServer,
  HiOutlineSwitchVertical,
  HiOutlineVideoCamera,
  HiOutlineDesktopComputer,
  HiOutlineAcademicCap,
  HiOutlineIdentification,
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
  HiOutlineUserAdd,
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
  HiOutlineCollection,
  HiOutlineExclamationCircle,
  HiOutlineClipboardCheck,
  HiOutlineViewBoards,
  HiOutlineFingerPrint,
  HiOutlineChatAlt2,
  HiOutlinePresentationChartBar,
  HiOutlineFilm,
  HiOutlineStatusOnline,
} from 'react-icons/hi';
import { HiOutlineMagnifyingGlass, HiOutlineXMark } from 'react-icons/hi2';
import { MdOutlineSensorDoor } from 'react-icons/md';
import { Input, Menu, MenuItem } from './ui';
import { menuCodesForPath } from '../data/menuAccess';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { useMenuAccess } from '../context/useMenuAccess';
import { hasFlag, MODULE_ACCOUNTING, MODULE_ELEVATOR, MODULE_PARKING, MODULE_VISITOR } from '../types/applicationInfo';
import { matchesSearchTokens, toSearchTokens } from '../utils/searchText';
import useWindowSize from './ui/hooks/useWindowSize';

/** A page or a group with a `module` is shown only when the licence has it. */
type MenuLeaf = { key: string; icon: (typeof HiOutlineViewGrid); path: string | null; matchSubpaths?: boolean; module?: number };

const STANDALONE_ITEMS: MenuLeaf[] = [{ key: 'dashboard', icon: HiOutlineViewGrid, path: '/dashboard' }];

const MENU_GROUPS: Array<{ key: string; icon: typeof HiOutlineViewGrid; module?: number; items: MenuLeaf[] }> = [
  {
    // Base information: persons, contractors and the lists they use; more base lists can join it later.
    key: 'baseInfoGroup',
    icon: HiOutlineDatabase,
    items: [
      { key: 'persons', icon: HiOutlineUsers, path: '/persons' },
      { key: 'contractors', icon: HiOutlineBriefcase, path: '/contractors' },
      { key: 'fieldOfStudies', icon: HiOutlineAcademicCap, path: '/field-of-studies' },
      { key: 'positions', icon: HiOutlineIdentification, path: '/positions' },
    ],
  },
  {
    key: 'propertyGroup',
    icon: HiOutlineOfficeBuilding,
    items: [
      { key: 'buildings', icon: HiOutlineOfficeBuilding, path: '/buildings' },
      { key: 'buildingUnits', icon: HiOutlineHome, path: '/building-units' },
      { key: 'buildingSpaces', icon: HiOutlineCube, path: '/building-spaces' },
      { key: 'elevators', icon: HiOutlineSwitchVertical, path: '/elevators', module: MODULE_ELEVATOR },
      { key: 'contracts', icon: HiOutlineClipboardList, path: '/contracts' },
    ],
  },
  {
    key: 'hardwareGroup',
    icon: HiOutlineServer,
    items: [
      { key: 'devices', icon: HiOutlineServer, path: '/devices' },
      { key: 'doors', icon: MdOutlineSensorDoor, path: '/doors' },
      { key: 'boardDesigner', icon: HiOutlineChip, path: '/devices/board-designer', matchSubpaths: true },
      { key: 'trafficMonitoring', icon: HiOutlineStatusOnline, path: '/traffic-monitoring' },
      { key: 'calendarTemplates', icon: HiOutlineTemplate, path: '/calendar-templates' },
      { key: 'calendars', icon: HiOutlineCalendar, path: '/calendars' },
      { key: 'accessLevels', icon: HiOutlineLockClosed, path: '/access-levels' },
      { key: 'accessGroups', icon: HiOutlineCollection, path: '/access-groups' },
      { key: 'tempAccessPersons', icon: HiOutlineFingerPrint, path: '/temp-access-persons' },
    ],
  },
  {
    key: 'cctvGroup',
    icon: HiOutlineVideoCamera,
    items: [
      { key: 'cameras', icon: HiOutlineVideoCamera, path: '/cameras' },
      { key: 'networkVideoRecorders', icon: HiOutlineFilm, path: '/network-video-recorders' },
      { key: 'cameraMonitoring', icon: HiOutlineDesktopComputer, path: '/camera-monitoring' },
    ],
  },
  {
    key: 'reservationGroup',
    icon: HiOutlineCalendar,
    items: [
      { key: 'reservationSettings', icon: HiOutlineCog, path: '/reservation-settings' },
      { key: 'reservations', icon: HiOutlineClipboardCheck, path: '/reservations' },
      { key: 'membershipSettings', icon: HiOutlineAdjustments, path: '/membership-settings' },
      { key: 'memberships', icon: HiOutlineIdentification, path: '/memberships' },
      { key: 'myReservations', icon: HiOutlineTicket, path: '/my-reservations' },
      { key: 'myMemberships', icon: HiOutlineUserCircle, path: '/my-memberships' },
    ],
  },
  {
    key: 'visitorGroup',
    icon: HiOutlineUserAdd,
    module: MODULE_VISITOR,
    items: [
      { key: 'visitorForms', icon: HiOutlineClipboardList, path: '/visitor-forms' },
      { key: 'visitorFormApprovals', icon: HiOutlineClipboardCheck, path: '/visitor-form-approvals' },
      { key: 'visitorSettings', icon: HiOutlineCog, path: '/visitor-settings' },
      { key: 'myVisitorForms', icon: HiOutlineUserAdd, path: '/my-visitor-forms' },
    ],
  },
  {
    key: 'surveyGroup',
    icon: HiOutlineChatAlt2,
    items: [
      { key: 'surveys', icon: HiOutlinePresentationChartBar, path: '/surveys', matchSubpaths: true },
      { key: 'mySurveys', icon: HiOutlineChatAlt2, path: '/my-surveys', matchSubpaths: true },
    ],
  },
  {
    key: 'parkingGroup',
    icon: HiOutlineMap,
    module: MODULE_PARKING,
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
      { key: 'parkingAttendance', icon: HiOutlineMap, path: '/attendance/parking', module: MODULE_PARKING },
      { key: 'carsInParking', icon: HiOutlineTruck, path: '/attendance/cars-in-parking', module: MODULE_PARKING },
      { key: 'doorAccessReport', icon: HiOutlineClipboardCheck, path: '/door-access-report' },
      { key: 'deviceLogReport', icon: HiOutlineStatusOnline, path: '/device-log-report' },
    ],
  },
  {
    key: 'finGroup',
    icon: HiOutlineCurrencyDollar,
    module: MODULE_ACCOUNTING,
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
    module: MODULE_ACCOUNTING,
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
  { key: 'settings', icon: HiOutlineCog, path: '/settings' },
];

const ALL_LEAVES: MenuLeaf[] = [...STANDALONE_ITEMS, ...MENU_GROUPS.flatMap((group) => group.items), ...TRAILING_ITEMS];
const GROUP_KEYS = new Map(MENU_GROUPS.map(({ key }) => [key, [key]]));
const NO_GROUP_KEYS: string[] = [];

const DEFAULT_SIDE_NAV_WIDTH = 240;
const MIN_SIDE_NAV_WIDTH = 160;
const MAX_SIDE_NAV_WIDTH = 420;

function ResizableSideMenu({ isOpen, children }: { isOpen: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const { width: windowWidth = window.innerWidth } = useWindowSize();
  const [preferredWidth, setPreferredWidth] = useState(DEFAULT_SIDE_NAV_WIDTH);
  const drag = useRef<AbortController | null>(null);

  useEffect(() => () => drag.current?.abort(), []);
  useEffect(() => {
    if (!isOpen) drag.current?.abort();
  }, [isOpen]);

  const maxWidth = Math.min(MAX_SIDE_NAV_WIDTH, Math.floor(windowWidth / 2));
  const minWidth = Math.min(MIN_SIDE_NAV_WIDTH, maxWidth);
  const clampWidth = (width: number) => Math.min(maxWidth, Math.max(minWidth, width));
  const width = clampWidth(preferredWidth);

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { pointerId, clientX: startX } = event;
    drag.current?.abort();
    const controller = new AbortController();
    drag.current = controller;
    const options = { signal: controller.signal };
    const endDrag = () => controller.abort();
    const endOnPointer = (pointer: globalThis.PointerEvent) => {
      if (pointer.pointerId === pointerId) endDrag();
    };

    window.addEventListener('pointermove', (pointer) => {
      if (pointer.pointerId !== pointerId) return;
      // The menu sits on the physical right in both layout directions.
      setPreferredWidth(clampWidth(width + startX - pointer.clientX));
    }, options);
    window.addEventListener('pointerup', endOnPointer, options);
    window.addEventListener('pointercancel', endOnPointer, options);
    window.addEventListener('blur', endDrag, options);
  };

  const resizeWithKey = (event: KeyboardEvent<HTMLDivElement>) => {
    let nextWidth: number;
    switch (event.key) {
      case 'ArrowLeft': nextWidth = width + 10; break;
      case 'ArrowRight': nextWidth = width - 10; break;
      case 'Home': nextWidth = minWidth; break;
      case 'End': nextWidth = maxWidth; break;
      default: return;
    }
    event.preventDefault();
    setPreferredWidth(clampWidth(nextWidth));
  };

  const resizeLabel = t('menu.resize');

  return (
    <aside
      id="dashboard-side-menu"
      hidden={!isOpen}
      className={`relative ${isOpen ? 'flex' : 'hidden'} shrink-0 flex-col border-l border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800`}
      style={{ width }}
    >
      <div
        role="separator"
        aria-label={resizeLabel}
        aria-orientation="vertical"
        aria-controls="dashboard-side-menu"
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        aria-valuenow={width}
        tabIndex={0}
        title={resizeLabel}
        className="absolute inset-y-0 -left-2 z-10 w-4 cursor-col-resize touch-none select-none before:absolute before:inset-y-0 before:left-1/2 before:w-0.5 after:absolute after:top-16 after:left-1/2 after:h-8 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-gray-400 dark:after:bg-gray-500 hover:before:bg-primary focus-visible:before:bg-primary active:before:bg-primary"
        onPointerDown={startResize}
        onKeyDown={resizeWithKey}
      />
      {children}
    </aside>
  );
}

export function SideMenu({ isOpen }: { isOpen: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { canAccess } = useMenuAccess();
  const { info } = useApplicationInfo();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const isLicensed = (module?: number) => module === undefined || info === null || hasFlag(info.modules, module);
  const isVisible = (item: MenuLeaf) => isLicensed(item.module) && (item.path === null || canAccess(menuCodesForPath(item.path)));
  const visibleGroups = MENU_GROUPS.filter((group) => isLicensed(group.module)).map((group) => ({ ...group, items: group.items.filter(isVisible) })).filter((group) => group.items.length > 0);

  const activeKey = ALL_LEAVES.find((item) => item.path === location.pathname
    || (item.matchSubpaths && item.path && location.pathname.startsWith(`${item.path}/`)))?.key ?? 'dashboard';
  const activeGroupKey = visibleGroups.find((group) => group.items.some((item) => item.key === activeKey))?.key;
  const activeGroupKeys = GROUP_KEYS.get(activeGroupKey ?? '') ?? NO_GROUP_KEYS;

  // A page matches by its own title or by its group's title (e.g. «مالی» lists every fin page).
  const searchTokens = toSearchTokens(query);
  const isSearching = searchTokens.length > 0;
  const results = isSearching
    ? [
      ...STANDALONE_ITEMS.map((item) => ({ item, groupKey: null })),
      ...visibleGroups.flatMap((group) => group.items.map((item) => ({ item, groupKey: group.key }))),
      ...TRAILING_ITEMS.filter(isVisible).map((item) => ({ item, groupKey: null })),
    ].filter(({ item, groupKey }) => item.path !== null
      && matchesSearchTokens(`${t(`menu.${item.key}`)} ${groupKey ? t(`menu.${groupKey}`) : ''}`, searchTokens))
    : [];

  useLayoutEffect(() => {
    if (isSearching && resultsRef.current) resultsRef.current.scrollTop = 0;
  }, [query, isSearching]);

  const handleSelect = (key: string) => {
    const item = ALL_LEAVES.find((menuItem) => menuItem.key === key);
    if (item?.path) {
      navigate(item.path);
    }
  };

  const resultButtons = () => Array.from(resultsRef.current?.querySelectorAll<HTMLElement>('.menu-item') ?? []);

  const clearSearch = () => {
    setQuery('');
    searchRef.current?.focus();
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && results.length > 0) {
      event.preventDefault();
      handleSelect(results[0].item.key);
    } else if (event.key === 'ArrowDown' && results.length > 0) {
      event.preventDefault();
      resultButtons()[0]?.focus();
    } else if (event.key === 'Escape' && query) {
      event.preventDefault();
      setQuery('');
    }
  };

  const handleResultsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = resultButtons();
    const index = buttons.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = index + (event.key === 'ArrowDown' ? 1 : -1);
      if (next < 0) searchRef.current?.focus();
      else buttons[Math.min(next, buttons.length - 1)].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      clearSearch();
    }
  };

  const searchLabel = t('menu.search');
  const direction = i18n.dir();

  return (
    <ResizableSideMenu isOpen={isOpen}>
      <div role="search" className="shrink-0 px-3 pt-3">
        <Input
          ref={searchRef}
          size="sm"
          type="text"
          role="searchbox"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          value={query}
          placeholder={searchLabel}
          aria-label={searchLabel}
          aria-controls="side-menu-search-results"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleSearchKeyDown}
          prefix={<HiOutlineMagnifyingGlass aria-hidden="true" className="text-base" />}
          suffix={query ? (
            <button
              type="button"
              aria-label={t('menu.clearSearch')}
              title={t('menu.clearSearch')}
              className="flex items-center rounded p-0.5 text-gray-500 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary dark:text-gray-400"
              onClick={clearSearch}
            >
              <HiOutlineXMark aria-hidden="true" className="text-base" />
            </button>
          ) : undefined}
        />
        <p className="sr-only" aria-live="polite">{isSearching ? t('menu.resultsCount', { total: results.length }) : ''}</p>
      </div>
      <div id="side-menu-search-results" ref={resultsRef} hidden={!isSearching} dir="ltr"
        className="side-menu-scroll" onKeyDown={handleResultsKeyDown}>
        <div dir={direction} className="p-3">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">{t('menu.noResults')}</p>
          ) : (
            <Menu>
              <Menu.MenuGroup label={t('menu.searchResults')}>
                {results.map(({ item: { key, icon: Icon }, groupKey }) => (
                  <MenuItem key={key} eventKey={key} asElement="button" isActive={key === activeKey} onSelect={handleSelect}
                    className="text-start focus-visible:outline-2 focus-visible:outline-primary">
                    <Icon className="shrink-0 text-xl" />
                    <span className="max-w-full shrink-0 truncate" title={t(`menu.${key}`)}>{t(`menu.${key}`)}</span>
                    {groupKey && (
                      <span className="ms-auto min-w-0 truncate text-xs font-normal text-gray-500 dark:text-gray-400"
                        title={t(`menu.${groupKey}`)}>
                        {t(`menu.${groupKey}`)}
                      </span>
                    )}
                  </MenuItem>
                ))}
              </Menu.MenuGroup>
            </Menu>
          )}
        </div>
      </div>
      <div id="side-menu-navigation" hidden={isSearching} dir="ltr" role="region" aria-label={t('menu.groupTitle')}
        tabIndex={0} className="side-menu-scroll focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
        <div dir={direction} className="p-3">
          <Menu
            defaultExpandedKeys={activeGroupKeys}
            defaultCollapseActiveKeys={activeGroupKeys}
          >
            <Menu.MenuGroup label={t('menu.groupTitle')}>
              {STANDALONE_ITEMS.map(({ key, icon: Icon }) => (
                <MenuItem key={key} eventKey={key} isActive={key === activeKey} onSelect={handleSelect}>
                  <Icon className="shrink-0 text-xl" />
                  <span className="truncate" title={t(`menu.${key}`)}>{t(`menu.${key}`)}</span>
                </MenuItem>
              ))}

              {visibleGroups.map((group) => (
                <Menu.MenuCollapse
                  key={group.key}
                  eventKey={group.key}
                  active={group.key === activeGroupKey}
                  className="[&>span:first-child]:min-w-0"
                  label={
                    <span className="flex min-w-0 items-center gap-2">
                      <group.icon className="shrink-0 text-xl" />
                      <span className="truncate" title={t(`menu.${group.key}`)}>{t(`menu.${group.key}`)}</span>
                    </span>
                  }
                >
                  {group.items.map(({ key, icon: Icon }) => (
                    <MenuItem key={key} eventKey={key} isActive={key === activeKey} onSelect={handleSelect}>
                      <Icon className="shrink-0 text-xl" />
                      <span className="truncate" title={t(`menu.${key}`)}>{t(`menu.${key}`)}</span>
                    </MenuItem>
                  ))}
                </Menu.MenuCollapse>
              ))}

              {TRAILING_ITEMS.filter(isVisible).map(({ key, icon: Icon }) => (
                <MenuItem key={key} eventKey={key} isActive={key === activeKey} onSelect={handleSelect}>
                  <Icon className="shrink-0 text-xl" />
                  <span className="truncate" title={t(`menu.${key}`)}>{t(`menu.${key}`)}</span>
                </MenuItem>
              ))}
            </Menu.MenuGroup>
          </Menu>
        </div>
      </div>
    </ResizableSideMenu>
  );
}

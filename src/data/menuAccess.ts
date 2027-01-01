/**
 * Which user-group menu code(s) unlock each page. A user may open a page when their group holds ANY of the listed codes (view or edit),
 * or is unrestricted (system admin / Admin access type). Derived from the `[AuthorizeRoles]` of the backend controllers each page talks to.
 * Paths are matched by the longest prefix, so `/buildings/:id` falls under `/buildings`. Paths without a rule (e.g. `/dashboard`) are open.
 */
const MENU_RULES: Array<[prefix: string, codes: number[]]> = [
  ['/settings', [99]],
  // personnel
  ['/persons', [6]],
  ['/field-of-studies', [14]],
  ['/positions', [3]],
  // property
  ['/buildings', [4]],
  ['/floors', [4]],
  ['/building-units', [4]],
  ['/building-spaces', [4]],
  ['/contracts', [4]],
  ['/contractors', [12]],
  // hardware & access
  ['/devices', [1000]],
  ['/doors', [1000, 2065]],
  ['/cameras', [1001]],
  ['/camera-monitoring', [1007, 1001]],
  ['/traffic-monitoring', [1005]],
  ['/network-video-recorders', [1008]],
  ['/elevators', [2105]],
  ['/calendar-templates', [2060]],
  ['/calendars', [2061]],
  ['/access-levels', [2063]],
  ['/access-groups', [2064]],
  ['/temp-access-persons', [2066]],
  // parking
  ['/parkings', [4001]],
  ['/park-place-groups', [4002]],
  ['/cars', [4000]],
  // access reports
  ['/attendance', [10001, 10063, 2101, 1010]],
  ['/attendance/invalid', [10062, 10063]],
  ['/attendance/parking', [10060, 4004]],
  ['/attendance/cars-in-parking', [10061]],
  ['/door-access-report', [10002]],
  ['/device-log-report', [10021, 1000]],
  // space reservation & membership
  ['/reservations', [9000, 9001]],
  ['/memberships', [9003, 9004]],
  ['/reservation-settings', [4]],
  ['/membership-settings', [4]],
  ['/my-reservations', [9002]],
  ['/my-memberships', [9005]],
  // visitors
  ['/visitor-forms', [3004]],
  ['/visitor-form-approvals', [3005]],
  ['/my-visitor-forms', [3006]],
  ['/visitor-settings', [3100]],
  // surveys
  ['/surveys', [11000]],
  ['/my-surveys', [11001]],
  // fin
  ['/fin-setup', [8000, 99, 9]],
  ['/fin/charge-plans', [8007]],
  ['/fin/charge-issues', [8007]],
  ['/fin/service-billing-types', [8007]],
  ['/fin/service-billings', [8007]],
  ['/fin/late-fee-runs', [8007]],
  ['/fin/cash-accounts', [8002]],
  ['/fin/cash-transfers', [8002]],
  ['/fin/fund-transfers', [8002]],
  ['/fin/cheques', [8002]],
  ['/fin/cheque-fates', [8002]],
  ['/fin/receipts', [8008]],
  ['/fin/building-deposits', [8008]],
  ['/fin/unidentified-deposits', [8008]],
  ['/fin/forgivenesses', [8008]],
  ['/fin/party-payments', [8006]],
  ['/fin/expense-invoices', [8006]],
  ['/fin/payrolls', [8009]],
  ['/fin/journal-entries', [8004]],
  ['/fin/reports', [8011]],
  ['/fin/reports/my-statement', [8012]],
  // access management
  ['/user-groups', [9]],
  ['/users', [8]],
];

const RULES_LONGEST_FIRST = [...MENU_RULES].sort((a, b) => b[0].length - a[0].length);

/** The menu codes that unlock `pathname`, or null when the page needs no menu permission. */
export function menuCodesForPath(pathname: string): number[] | null {
  const rule = RULES_LONGEST_FIRST.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return rule ? rule[1] : null;
}

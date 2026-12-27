// Creates (once) the test user groups and users used by permission checks, through the same API the UI uses.
//   PW View <code>  — group with view-only access (1) to the given menu code(s), user pw_view_<code>
//   PW Edit <code>  — group with view+edit access (2), user pw_edit_<code>
//   PW None         — group with only the persons menu (6), user pw_none
// All groups: access type AllBuildings (3). Password: env GUARDIAN_UI_TEST_PASSWORD.
// After creating a user, run in SQL: UPDATE core.Users SET PasswordChangeDate = GETDATE() WHERE UserName LIKE 'pw[_]%'
// (the Save endpoint adds when id is the empty GUID; a new user must change the password on first login, error 1051).
// Usage: node tools/ui-check/setup-permission-users.mjs 2105
import { BASE_URL } from './session.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const codes = process.argv.slice(2).map(Number).filter(Boolean);
const password = process.env.GUARDIAN_UI_TEST_PASSWORD;
if (!codes.length || !password) throw new Error('Usage: GUARDIAN_UI_TEST_PASSWORD=... node setup-permission-users.mjs <menuCode>...');

async function call(path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const { token } = await call('/api/core/Auth/Token', null, {
  userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD,
});
const groups = await call('/api/core/UserGroup/GetAll', token);
const people = await call('/api/core/Person/SearchSummaryByFullName/1/1?q=', token);
const personId = people[0]?.id;
if (!personId) throw new Error('No active person to link the test users to');

// Location-scoped data (elevators, devices, ...) is visible only for the group's locations: give the groups all of them.
const locations = await call('/api/core/Location/GetAll', token);

async function ensureGroup(title, menus) {
  const existing = groups.find((group) => group.title === title);
  const id = existing?.id ?? crypto.randomUUID();
  const saved = await call(existing ? '/api/core/UserGroup/Save' : '/api/core/UserGroup/Add', token, {
    id, title, accessType: 3, maxConcurrentSessions: 5, cidrPrefix: null, cidrPrefixLength: null,
    userGroupBuildings: [], userGroupPersons: [], userGroupContractors: [], userGroupAccesses: [],
    userGroupLocations: locations.map(({ id: locationId }) => ({ userGroupId: id, locationId })),
    userGroupMenus: menus.map(([menuCode, accessType]) => ({ userGroupId: id, menuCode, accessType })),
  });
  console.log(existing ? 'updated group' : 'created group', title, `(${locations.length} locations)`);
  return existing ? id : saved; // the server gives a new group its own id and answers it
}

async function ensureUser(username, userGroupId) {
  // a group that was only just added is not always known to the user service yet (error 10): try again a few times;
  // 1015 = the user exists already
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      await call('/api/core/Account/Save/0', token, {
        id: '00000000-0000-0000-0000-000000000000', userGroupId, username, password, isSystemAdmin: false, isActive: true, expireDate: null, personId,
      });
      console.log('created user', username);
      return;
    } catch (error) {
      if (String(error.message).includes('"errorCodes":[1015]')) {
        console.log('user', username, 'exists already');
        return;
      }
      if (attempt === 6) console.log('user', username, 'not created:', error.message.slice(0, 160));
      else await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

for (const code of codes) {
  await ensureUser(`pw_view_${code}`, await ensureGroup(`PW View ${code}`, [[code, 1]]));
  await ensureUser(`pw_edit_${code}`, await ensureGroup(`PW Edit ${code}`, [[code, 2]]));
}
await ensureUser('pw_none', await ensureGroup('PW None', [[6, 1]]));
console.log('UI:', BASE_URL);

import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const axios = createRequire(import.meta.url)('axios');
let requests = [];
axios.defaults.adapter = async (config) => {
  requests.push({ url: config.url, method: config.method, body: JSON.parse(config.data) });
  return { data: { data: { changed: 2, memberCount: 2 } } };
};
const { contactSelectionAfterSearch, contactSelectionFilters } =
  await import('../lib/contact-selection.ts');
const { createContactList, updateContactListMembers } = await import('../lib/contact-lists-api.ts');
const { deleteSelectedContacts, exportSelectedContacts, updateSelectedContactsMarketing } =
  await import('../lib/api.ts');

const firstId = '11111111-1111-4111-8111-111111111111';
const secondId = '22222222-2222-4222-8222-222222222222';
const listId = '33333333-3333-4333-8333-333333333333';

test('contacts picked from separate searches are submitted together to the open list', async () => {
  requests = [];
  let selection = { mode: 'selected', ids: [firstId] };
  selection = contactSelectionAfterSearch(selection);
  assert.deepEqual(selection.ids, [firstId]);
  selection = { ...selection, ids: [...selection.ids, secondId] };
  selection = contactSelectionAfterSearch(selection);
  const filters = contactSelectionFilters(selection, { q: 'Second contact', searchField: 'name' });
  await updateContactListMembers('12', listId, 'PUT', { selection, filters });
  assert.deepEqual(requests, [
    {
      url: `/tenants/12/contact-lists/${listId}/members`,
      method: 'put',
      body: { selection: { mode: 'selected', ids: [firstId, secondId] } },
    },
  ]);
});

test('selecting a visible page keeps all 25 picks when searching for another contact', () => {
  const ids = Array.from(
    { length: 25 },
    (_, index) => `11111111-1111-4111-8111-${String(index).padStart(12, '0')}`,
  );
  const selection = contactSelectionAfterSearch({ mode: 'selected', ids });
  assert.deepEqual(selection.ids, ids);
  assert.equal(selection.ids.length, 25);
});

test('removing explicit picks across searches retains the open list scope', async () => {
  requests = [];
  const selection = { mode: 'selected', ids: [firstId, secondId] };
  const filters = contactSelectionFilters(selection, {
    listId,
    q: 'Second contact',
    salesforceConnectId: firstId,
  });
  await updateContactListMembers('12', listId, 'DELETE', { selection, filters });
  assert.deepEqual(requests[0].body, { selection, filters: { listId } });
});

test('list creation and contact actions include explicit picks outside the latest search', async () => {
  requests = [];
  const selection = { mode: 'selected', ids: [firstId, secondId] };
  const filters = contactSelectionFilters(selection, { q: 'Second contact', searchField: 'email' });
  await createContactList('12', 'Selected contacts', { selection, filters });
  await exportSelectedContacts('12', selection, filters);
  await updateSelectedContactsMarketing('12', selection, true, filters);
  await deleteSelectedContacts('12', selection, filters);
  assert.deepEqual(requests[0].body.membership, { selection });
  assert.deepEqual(requests[1].body, selection);
  assert.deepEqual(requests[2].body, { selection, marketingOptIn: true });
  assert.deepEqual(requests[3].body, selection);
});

test('select all keeps its search filters and exclusions until the search changes', async () => {
  requests = [];
  const selection = { mode: 'all', excludedIds: [secondId] };
  const search = { q: 'Mumbai', searchField: 'city' };
  const filters = contactSelectionFilters(selection, search);
  await updateContactListMembers('12', listId, 'PUT', { selection, filters });
  assert.deepEqual(requests[0].body, { selection, filters: search });
  assert.deepEqual(contactSelectionAfterSearch(selection), { mode: 'selected', ids: [] });
});

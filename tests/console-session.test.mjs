import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

// The Next.js source is loaded as CommonJS by tsx in this package. Configure
// that Axios instance before creating the API client, using its public adapter.
const axios = createRequire(import.meta.url)('axios');
const { AxiosError } = axios;
let transport = () => assert.fail('Unexpected API request');
axios.defaults.adapter = (config) => transport(config);
const { loadConsoleSession } = await import('../lib/console-session.ts');

const user = { isAdmin: false, tenantId: 12, tenantUserId: 'member-id', role: 'AGENT' };

function fail(config, status) {
  throw new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, undefined, {
    status,
    data: { msg: 'Session rejected' },
    headers: {},
    config,
  });
}

test('returning members and admins use one session check without metadata bootstrap or token refresh', async (t) => {
  for (const data of [user, { isAdmin: true }]) {
    const calls = [];
    transport = t.mock.fn(async (config) => {
      calls.push(config);
      assert.equal(config.method, 'get');
      assert.equal(config.url, '/auth/session');
      assert.equal(config.headers.Authorization, 'Bearer signed-token');
      return { data: { data } };
    });
    const controller = new AbortController();
    assert.deepEqual(await loadConsoleSession('signed-token', controller.signal), {
      data,
      refreshToken: false,
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].signal, controller.signal);
    t.mock.restoreAll();
  }
});

test('missing membership or stale claims fall back to the existing onboarding and recovery response', async (t) => {
  for (const response of [
    { data: null, onboarding: { email: 'member@example.test', invitations: [] } },
    { data: user, refreshToken: true },
  ]) {
    const calls = [];
    transport = t.mock.fn(async (config) => {
      calls.push(config);
      if (calls.length === 1) fail(config, 403);
      assert.equal(config.method, 'post');
      assert.equal(config.headers.Authorization, 'Bearer signed-token');
      return { data: response };
    });
    assert.deepEqual(
      await loadConsoleSession('signed-token', new AbortController().signal),
      response,
    );
    assert.equal(calls.length, 2);
    t.mock.restoreAll();
  }
});

test('invalid authentication and unavailable APIs do not trigger extra bootstrap requests', async (t) => {
  for (const status of [401, 500, 503]) {
    const calls = t.mock.fn(async (config) => fail(config, status));
    transport = calls;
    await assert.rejects(
      loadConsoleSession('signed-token', new AbortController().signal),
      (error) => error.status === status,
    );
    assert.equal(calls.mock.callCount(), 1);
    t.mock.restoreAll();
  }
});

test('leaving the session screen does not start bootstrap after its first request is cancelled', async (t) => {
  const controller = new AbortController();
  const calls = t.mock.fn(async (config) => {
    controller.abort();
    fail(config, 403);
  });
  transport = calls;
  await assert.rejects(loadConsoleSession('signed-token', controller.signal));
  assert.equal(calls.mock.callCount(), 1);
});

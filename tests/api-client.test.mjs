import test from 'node:test';
import assert from 'node:assert/strict';

function createStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    }
  };
}

test('apiRequest refreshes access token on 401 and retries once', async () => {
  const storage = createStorage({
    access_token: 'expired-token',
    refresh_token: 'refresh-token'
  });

  global.window = {
    localStorage: storage,
    location: {
      hostname: 'localhost',
      href: ''
    }
  };

  const calls = [];
  global.fetch = async (url, options = {}) => {
    calls.push({ url, options });

    if (url === 'https://son.ndwcdy.me/api/v1/core/data' && calls.length === 1) {
      return {
        status: 401,
        ok: false,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ message: 'Unauthorized' }),
        text: async () => 'Unauthorized'
      };
    }

    if (url === 'https://son.ndwcdy.me/api/v1/core/auth/refresh-token') {
      return {
        status: 200,
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          data: {
            access_token: 'new-access-token',
            refresh_token: 'new-refresh-token'
          }
        }),
        text: async () => ''
      };
    }

    return {
      status: 200,
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ code: 200, data: { ok: true } }),
      text: async () => ''
    };
  };

  const { apiRequest } = await import(`../assets/js/api-client.js?case=${Date.now()}`);
  const response = await apiRequest('/core/data');

  assert.deepEqual(response, { code: 200, data: { ok: true } });
  assert.equal(storage.getItem('access_token'), 'new-access-token');
  assert.equal(storage.getItem('refresh_token'), 'new-refresh-token');
  assert.equal(calls[2].options.headers.get('Authorization'), 'Bearer new-access-token');
});

test('requireRole redirects doctor away from admin pages', async () => {
  const storage = createStorage({
    access_token: 'valid-token',
    refresh_token: 'refresh-token',
    userRole: 'DOCTOR'
  });

  global.window = {
    localStorage: storage,
    location: {
      hostname: 'localhost',
      href: ''
    }
  };

  const { requireRole } = await import(`../assets/js/api-client.js?case=role-${Date.now()}`);
  const allowed = requireRole(['ADMIN']);

  assert.equal(allowed, false);
  assert.equal(window.location.href, 'doctor-workspace.html');
});

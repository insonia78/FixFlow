import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const session = { access_token: 'user-access-token', refresh_token: 'user-refresh-token', expires_at: 4102444800 };
  const user = { id: 'user-1', email: 'member@example.com' };
  const eq = vi.fn().mockResolvedValue({ data: [{ workspace_id: 'workspace-1' }], error: null });
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const createClient = vi.fn(() => ({
    auth: {
      signInWithPassword: vi.fn().mockResolvedValue({ data: { session, user }, error: null }),
      setSession: vi.fn().mockResolvedValue({ data: { session, user }, error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user }, error: null })
    },
    from
  }));
  return { createClient, from, select, eq, session, user };
});

vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
import { createApp } from './app.js';

describe('Express API', () => {
  let server;
  let base;
  const origin = 'http://127.0.0.1:5173';
  const headers = { origin, 'X-FixFlow-Request': '1', 'Content-Type': 'application/json' };

  beforeAll(async () => {
    const app = createApp({ url: 'https://example.supabase.co', key: 'test-key', sessionSecret: 'a'.repeat(32), origin });
    server = await new Promise(resolve => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => new Promise(resolve => server.close(resolve)));
  beforeEach(() => vi.clearAllMocks());

  it('rejects unauthenticated access and cross-origin mutations', async () => {
    expect((await fetch(`${base}/api/memberships`)).status).toBe(401);
    const response = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST', headers: { ...headers, origin: 'https://untrusted.example' },
      body: JSON.stringify({ email: 'member@example.com', password: 'password123' })
    });
    expect(response.status).toBe(403);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it('keeps tokens in an encrypted cookie and uses the user token for database access', async () => {
    const login = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST', headers, body: JSON.stringify({ email: 'member@example.com', password: 'password123' })
    });
    expect(login.status).toBe(200);
    expect(await login.json()).toEqual({ user: mocks.user });
    const cookie = login.headers.get('set-cookie');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).not.toContain(mocks.session.access_token);
    expect(cookie).not.toContain(mocks.session.refresh_token);
    const response = await fetch(`${base}/api/memberships`, { headers: { cookie: cookie.split(';')[0] } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([{ workspace_id: 'workspace-1' }]);
    const userClient = mocks.createClient.mock.calls.find(([, , options]) => options.accessToken);
    expect(await userClient[2].accessToken()).toBe('user-access-token');
    expect(mocks.from).toHaveBeenCalledWith('members');
    expect(mocks.eq).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('rejects tampered session cookies', async () => {
    const response = await fetch(`${base}/api/memberships`, { headers: { cookie: 'fixflow_session=invalid' } });
    expect(response.status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });
});

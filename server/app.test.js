import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const session = { access_token: 'user-access-token', refresh_token: 'user-refresh-token', expires_at: 4102444800 };
  const user = { id: 'user-1', email: 'member@example.com' };
  const eq = vi.fn().mockResolvedValue({ data: [{ workspace_id: 'workspace-1' }], error: null });
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const download = vi.fn();
  const removeChannel = vi.fn();
  const channel = { on: vi.fn().mockReturnThis(), subscribe: vi.fn((callback) => callback('SUBSCRIBED')) };
  const createClient = vi.fn(() => ({
    auth: {
      signInWithPassword: vi.fn().mockResolvedValue({ data: { session, user }, error: null }),
      setSession: vi.fn().mockResolvedValue({ data: { session, user }, error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user }, error: null })
    },
    from,
    storage: { from: () => ({ download }) },
    realtime: { setAuth: vi.fn() },
    channel: () => channel,
    removeChannel
  }));
  return { createClient, from, select, eq, download, channel, removeChannel, session, user };
});

vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
import { createApp } from './app.js';

describe('Express API', () => {
  let server;
  let base;
  const origin = 'http://127.0.0.1:5173';
  const headers = { origin, 'X-FixFlow-Request': '1', 'Content-Type': 'application/json' };

  beforeAll(async () => {
    const app = createApp({
      url: 'https://example.supabase.co',
      key: 'test-key',
      sessionSecret: 'a'.repeat(32),
      origin,
      maxStreamDuration: 50
    });
    server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  beforeEach(() => vi.clearAllMocks());

  it('rejects unauthenticated access and cross-origin mutations', async () => {
    expect((await fetch(`${base}/api/memberships`)).status).toBe(401);
    const response = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST',
      headers: { ...headers, origin: 'https://untrusted.example' },
      body: JSON.stringify({ email: 'member@example.com', password: 'password123' })
    });
    expect(response.status).toBe(403);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it('keeps tokens in an encrypted cookie and uses the user token for database access', async () => {
    const login = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: 'member@example.com', password: 'password123' })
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

  it('accepts a 4 MiB attachment and rejects one byte more', async () => {
    const login = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: 'member@example.com', password: 'password123' })
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    for (const [size, status] of [
      [4 * 1024 * 1024, 400],
      [4 * 1024 * 1024 + 1, 413]
    ]) {
      const body = new FormData();
      body.append('file', new Blob([new Uint8Array(size)]), 'file.bin');
      const response = await fetch(`${base}/api/attachments`, {
        method: 'POST',
        headers: { origin, 'X-FixFlow-Request': '1', cookie },
        body
      });
      expect(response.status).toBe(status);
      if (status === 413) expect((await response.json()).error).toBe('Attachments must be 4 MiB or smaller.');
    }
  });

  it('streams existing attachments larger than the new upload limit', async () => {
    const login = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: 'member@example.com', password: 'password123' })
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const size = 5 * 1024 * 1024;
    mocks.from.mockImplementationOnce(() => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: { path: 'workspace/file' }, error: null }) }) })
    }));
    mocks.download.mockResolvedValueOnce({ data: new Blob([new Uint8Array(size)]), error: null });
    const response = await fetch(`${base}/api/attachments/file-id/file`, { headers: { cookie } });
    expect(response.status).toBe(200);
    expect((await response.arrayBuffer()).byteLength).toBe(size);
  });

  it('requests a clean live-update reconnection before the function timeout', async () => {
    const login = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: 'member@example.com', password: 'password123' })
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    mocks.from.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: { workspace_id: 'workspace-1' }, error: null }) })
        })
      })
    }));
    const response = await fetch(`${base}/api/workspaces/workspace-1/events`, { headers: { cookie } });
    expect(await response.text()).toContain('event: ready\ndata: {}\n\nevent: reconnect\ndata: {}\n\n');
    expect(mocks.removeChannel).toHaveBeenCalledWith(mocks.channel);
  });
});

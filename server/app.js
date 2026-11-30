import express from 'express';
import multer from 'multer';
import { createClient } from '@supabase/supabase-js';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MAX_ATTACHMENT_SIZE } from '../shared/attachments.js';

const tables = ['equipment', 'reports', 'work_orders', 'parts', 'members', 'attachments'];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_ATTACHMENT_SIZE, files: 1 } });

export function createApp({ url, key, sessionSecret, origin, secure = false, maxStreamDuration = Infinity }) {
  if (!url || !key || !sessionSecret || sessionSecret.length < 32 || !origin) {
    throw new Error(
      'SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, APP_ORIGIN and a SESSION_SECRET of at least 32 characters are required.'
    );
  }
  const encryptionKey = createHash('sha256').update(sessionSecret).digest();
  const app = express();
  const client = () =>
    createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const userClient = (token) =>
    createClient(url, key, {
      accessToken: async () => token,
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  const cookieOptions = { httpOnly: true, secure, sameSite: 'strict', path: '/api', maxAge: 30 * 24 * 60 * 60 * 1000 };

  function writeSession(res, session) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token })),
      cipher.final()
    ]);
    res.cookie(
      'fixflow_session',
      Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url'),
      cookieOptions
    );
  }
  function readSession(req) {
    const match = /(?:^|;\s*)fixflow_session=([^;]+)/.exec(req.headers.cookie || '');
    if (!match) return null;
    try {
      const value = Buffer.from(match[1], 'base64url');
      const cipher = createDecipheriv('aes-256-gcm', encryptionKey, value.subarray(0, 12));
      cipher.setAuthTag(value.subarray(12, 28));
      return JSON.parse(Buffer.concat([cipher.update(value.subarray(28)), cipher.final()]).toString());
    } catch {
      return null;
    }
  }
  function clearSession(res) {
    res.clearCookie('fixflow_session', { ...cookieOptions, maxAge: undefined });
  }
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const unwrap = (result) => {
    if (result.error) throw result.error;
    return result.data;
  };
  const isInvalidSession = (error) => [400, 401, 403].includes(error?.status);
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      (req.get('Origin') !== origin || req.get('X-FixFlow-Request') !== '1')
    ) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.post(
    '/api/auth/sign-in',
    wrap(async (req, res) => {
      const result = unwrap(
        await client().auth.signInWithPassword({ email: req.body.email, password: req.body.password })
      );
      writeSession(res, result.session);
      res.json({ user: result.user });
    })
  );
  app.post(
    '/api/auth/sign-up',
    wrap(async (req, res) => {
      const result = unwrap(
        await client().auth.signUp({
          email: req.body.email,
          password: req.body.password,
          options: { emailRedirectTo: origin }
        })
      );
      if (result.session) writeSession(res, result.session);
      res.json({ user: result.session ? result.user : null });
    })
  );
  app.post(
    '/api/auth/reset',
    wrap(async (req, res) => {
      unwrap(await client().auth.resetPasswordForEmail(req.body.email, { redirectTo: origin }));
      res.sendStatus(204);
    })
  );
  app.post(
    '/api/auth/callback',
    wrap(async (req, res) => {
      const result = unwrap(
        await client().auth.setSession({ access_token: req.body.accessToken, refresh_token: req.body.refreshToken })
      );
      writeSession(res, result.session);
      res.json({ user: result.user });
    })
  );
  app.use(
    '/api',
    wrap(async (req, res, next) => {
      const session = readSession(req);
      if (!session) return res.status(401).json({ error: 'Authentication required.' });
      const authClient = client();
      const result = await authClient.auth.setSession(session);
      if (result.error && !isInvalidSession(result.error)) throw result.error;
      if (result.error || !result.data.session) {
        clearSession(res);
        return res.status(401).json({ error: 'Session expired. Please sign in again.' });
      }
      const verified = await authClient.auth.getUser(result.data.session.access_token);
      if (verified.error && !isInvalidSession(verified.error)) throw verified.error;
      if (verified.error || !verified.data.user) {
        clearSession(res);
        return res.status(401).json({ error: 'Session expired. Please sign in again.' });
      }
      if (
        result.data.session.access_token !== session.access_token ||
        result.data.session.refresh_token !== session.refresh_token
      )
        writeSession(res, result.data.session);
      req.authClient = authClient;
      req.user = verified.data.user;
      req.token = result.data.session.access_token;
      req.expiresAt = result.data.session.expires_at;
      req.db = userClient(req.token);
      next();
    })
  );
  app.get('/api/auth/session', (req, res) => res.json({ user: req.user }));
  app.post(
    '/api/auth/sign-out',
    wrap(async (req, res) => {
      unwrap(await req.authClient.auth.signOut());
      clearSession(res);
      res.sendStatus(204);
    })
  );
  app.post(
    '/api/auth/password',
    wrap(async (req, res) => {
      unwrap(await req.authClient.auth.updateUser({ password: req.body.password }));
      const current = unwrap(await req.authClient.auth.getSession());
      if (current.session) writeSession(res, current.session);
      res.sendStatus(204);
    })
  );
  app.get(
    '/api/memberships',
    wrap(async (req, res) => {
      res.json(
        unwrap(
          await req.db.from('members').select('workspace_id, role, workspaces(id,name)').eq('user_id', req.user.id)
        )
      );
    })
  );
  app.get(
    '/api/workspaces/:workspaceId/data',
    wrap(async (req, res) => {
      const results = await Promise.all(
        tables.map((table) => req.db.from(table).select('*').eq('workspace_id', req.params.workspaceId))
      );
      res.json(Object.fromEntries(results.map((result, index) => [tables[index], unwrap(result)])));
    })
  );
  app.get(
    '/api/equipment/:id',
    wrap(async (req, res) => {
      res.json(unwrap(await req.db.from('equipment').select('*').eq('id', req.params.id).maybeSingle()));
    })
  );
  app.post(
    '/api/workspaces',
    wrap(async (req, res) => {
      res.json(unwrap(await req.db.rpc('create_workspace', { workspace_name: req.body.name })));
    })
  );
  app.post(
    '/api/workspaces/:workspaceId/members',
    wrap(async (req, res) => {
      unwrap(
        await req.db.rpc('add_member', {
          wid: req.params.workspaceId,
          member_email: req.body.email,
          member_role: req.body.role
        })
      );
      res.sendStatus(204);
    })
  );
  for (const table of ['equipment', 'reports', 'parts']) {
    app.post(
      `/api/${table}`,
      wrap(async (req, res) => {
        const values = table === 'reports' ? { ...req.body, reporter_id: req.user.id } : req.body;
        res.json(unwrap(await req.db.from(table).insert(values).select().single()));
      })
    );
  }
  for (const table of ['equipment', 'parts', 'work_orders']) {
    app.patch(
      `/api/${table}/:id`,
      wrap(async (req, res) => {
        res.json(unwrap(await req.db.from(table).update(req.body).eq('id', req.params.id).select().single()));
      })
    );
  }
  app.post(
    '/api/reports/:id/convert',
    wrap(async (req, res) => {
      res.json(unwrap(await req.db.rpc('convert_report', { rid: req.params.id })));
    })
  );
  app.post(
    '/api/work-orders/:id/assigned-update',
    wrap(async (req, res) => {
      unwrap(
        await req.db.rpc('update_assigned_work_order', {
          oid: req.params.id,
          new_status: req.body.status,
          notes: req.body.repair_notes,
          hours: req.body.labor_hours,
          parts: req.body.parts_used
        })
      );
      res.sendStatus(204);
    })
  );
  app.post(
    '/api/attachments',
    upload.single('file'),
    wrap(async (req, res) => {
      if (
        !req.file ||
        !['equipment_id', 'report_id', 'work_order_id'].includes(req.body.target) ||
        !req.body.workspaceId ||
        !req.body.id
      ) {
        return res.status(400).json({ error: 'File, workspace and attachment target are required.' });
      }
      const path = `${req.body.workspaceId}/${randomUUID()}`;
      unwrap(
        await req.db.storage.from('fixflow-files').upload(path, req.file.buffer, { contentType: req.file.mimetype })
      );
      const result = await req.db.from('attachments').insert({
        workspace_id: req.body.workspaceId,
        [req.body.target]: req.body.id,
        path,
        name: req.file.originalname
      });
      if (result.error) throw new Error(`Record saved, but attachment could not be linked: ${result.error.message}`);
      res.sendStatus(204);
    })
  );
  app.get(
    '/api/attachments/:id/file',
    wrap(async (req, res) => {
      const attachment = unwrap(await req.db.from('attachments').select('path').eq('id', req.params.id).single());
      const file = unwrap(await req.db.storage.from('fixflow-files').download(attachment.path));
      res.set({
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment',
        'X-Content-Type-Options': 'nosniff'
      });
      await pipeline(Readable.fromWeb(file.stream()), res);
    })
  );
  app.get(
    '/api/workspaces/:workspaceId/events',
    wrap(async (req, res) => {
      const membership = unwrap(
        await req.db
          .from('members')
          .select('workspace_id')
          .eq('workspace_id', req.params.workspaceId)
          .eq('user_id', req.user.id)
          .maybeSingle()
      );
      if (!membership) return res.status(403).json({ error: 'Workspace access required.' });
      await req.db.realtime.setAuth(req.token);
      res.set({ 'Content-Type': 'text/event-stream', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.flushHeaders();
      const channel = req.db.channel(`workspace-${req.params.workspaceId}-${randomUUID()}`);
      for (const table of tables)
        channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table, filter: `workspace_id=eq.${req.params.workspaceId}` },
          () => {
            res.write(`event: change\ndata: ${JSON.stringify({ table })}\n\n`);
          }
        );
      channel.subscribe((status, error) => {
        if (status === 'SUBSCRIBED') res.write('event: ready\ndata: {}\n\n');
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Realtime subscription failed:', error || status);
          res.end();
        }
      });
      const keepAlive = setInterval(() => res.write(': keep-alive\n\n'), 15000);
      const expires = setTimeout(
        () => {
          res.write('event: reconnect\ndata: {}\n\n');
          res.end();
        },
        Math.min(maxStreamDuration, Math.max(1000, req.expiresAt * 1000 - Date.now() + 1000))
      );
      res.on('close', () => {
        clearInterval(keepAlive);
        clearTimeout(expires);
        req.db.removeChannel(channel);
      });
    })
  );
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    console.error('API error:', err);
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Attachments must be 4 MiB or smaller.' });
    }
    const status = err instanceof multer.MulterError ? 400 : err.status >= 400 && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: err.message || 'Internal server error.' });
  });
  return app;
}

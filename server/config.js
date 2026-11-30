import { createApp } from './app.js';

export function createConfiguredApp() {
  return createApp({
    url: process.env.SUPABASE_URL,
    key: process.env.SUPABASE_PUBLISHABLE_KEY,
    sessionSecret: process.env.SESSION_SECRET,
    origin: process.env.APP_ORIGIN,
    secure: process.env.NODE_ENV === 'production' || process.env.VERCEL === '1',
    maxStreamDuration: process.env.VERCEL === '1' ? 240000 : Infinity
  });
}

import { createApp } from './app.js';

const app = createApp({
  url: process.env.SUPABASE_URL,
  key: process.env.SUPABASE_PUBLISHABLE_KEY,
  sessionSecret: process.env.SESSION_SECRET,
  origin: process.env.APP_ORIGIN,
  secure: process.env.NODE_ENV === 'production'
});
const port = Number(process.env.PORT || 3001);
app.listen(port, '127.0.0.1', () => console.log(`FixFlow API listening on ${port}`));

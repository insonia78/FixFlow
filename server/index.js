import { createConfiguredApp } from './config.js';

const app = createConfiguredApp();
const port = Number(process.env.PORT || 3001);
app.listen(port, '127.0.0.1', () => console.log(`FixFlow API listening on ${port}`));

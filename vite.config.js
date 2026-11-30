import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: process.env.VERCEL === '1' && process.env.PORT ? Number(process.env.PORT) : undefined,
    strictPort: process.env.VERCEL === '1' && Boolean(process.env.PORT),
    proxy: { '/api': 'http://127.0.0.1:3001' }
  },
  test: {
    include: ['src/**/*.test.js', 'server/**/*.test.js']
  }
});

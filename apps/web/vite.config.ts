import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // Same-origin /api in dev, as Caddy provides in production.
    proxy: { '/api': 'http://localhost:3000' },
  },
});

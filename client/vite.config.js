import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The browser talks to one address. Vite passes API requests on to Express.
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
});

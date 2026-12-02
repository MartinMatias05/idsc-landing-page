import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const { VITE_API_BASE_URL } = loadEnv(mode, import.meta.dirname);
  const api = new URL(VITE_API_BASE_URL || '/api/v1', 'http://localhost:3001');
  return {
    plugins: [react()],
    server: { port: 5173, proxy: { '/api/admin': api.origin } },
  };
});

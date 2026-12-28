import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import express from 'express';
import { createImmichRouter } from './server/immichProxy.ts';

function immichDevProxyPlugin(): Plugin {
  const apiApp = express();
  apiApp.use('/api/immich', createImmichRouter());

  return {
    name: 'sheetfit-immich-proxy',
    configureServer(server) {
      server.middlewares.use(apiApp);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), immichDevProxyPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  test: {
    environment: 'node',
  },
} as never);

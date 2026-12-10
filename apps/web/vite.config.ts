import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { resolveApiBaseUrl } from './src/lib/api-origin';

export default defineConfig(({ mode }) => {
  const pages = mode === 'pages';
  if (!pages) resolveApiBaseUrl(loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL);

  return {
    base: pages ? '/secure-service-desk/' : '/',
    plugins: [
      react(),
      {
        name: 'isolated-pages-entry',
        transformIndexHtml: {
          order: 'pre',
          handler: (html: string) =>
            pages ? html.replace('/src/main.tsx', '/src/demo/main.tsx') : html,
        },
      },
    ],
    server: {
      port: 3001,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: false,
        },
      },
    },
    preview: {
      port: 3001,
      strictPort: true,
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
    },
  };
});

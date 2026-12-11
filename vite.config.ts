import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { handleFederationRequest } from './server/federation';

function federationPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'epne-super-admin-federation',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleFederationRequest(req, res, env).then((handled) => {
          if (!handled) next();
        });
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleFederationRequest(req, res, env).then((handled) => {
          if (!handled) next();
        });
      });
    },
  };
}

// Libraries go into their own cached chunks so the app code stays small.
const vendorChunk = (id: string) => {
  if (!id.includes('node_modules')) return undefined;
  if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
  if (id.includes('@supabase')) return 'supabase';
  if (/[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|es-toolkit|immer|reselect|@reduxjs|react-redux|decimal\.js-light)[\\/]/.test(id)) return 'charts';
  return 'vendor';
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, '');
  return {
    plugins: [react(), tailwindcss(), federationPlugin(env)],
    resolve: {
      alias: {
        '@epne/shared': path.resolve(import.meta.dirname, '../../packages/shared/src'),
      },
    },
    server: {
      fs: {
        allow: ['../..'],
      },
    },
    build: {
      rollupOptions: {
        output: { manualChunks: vendorChunk },
      },
    },
  };
});

import express from 'express';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { createSearchApiRouter } from './src/server/engineApi';
import { createArchiveDownloadRouter } from './hiDownloadRouter';
import { createGoogleDriveRouter } from './hiDriveRouter';

function searchEngineApiPlugin(): Plugin {
  return {
    name: 'hi-search-engine-api',
    configureServer(server) {
      const app = express();
      app.use(createArchiveDownloadRouter());
      app.use('/api', (_req: express.Request, res: express.Response, next: express.NextFunction) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        next();
      });
      app.use(express.json({ limit: '50mb' }));
      app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (err && err instanceof SyntaxError && 'body' in err) {
          return res.status(400).json({ error: 'Invalid JSON request body', code: 'INVALID_JSON' });
        }
        return next(err);
      });

      app.use('/api/drive', createGoogleDriveRouter());

      try {
        const apiRouter = createSearchApiRouter();
        app.use('/api', apiRouter);
      } catch (initErr: any) {
        console.error('[HI Vite Plugin API Init Error]', initErr);
        app.use('/api', (_req: express.Request, res: express.Response) => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.status(503).json({
            error: initErr?.message || 'Backend API initialization failure',
            code: 'API_INIT_FAILED'
          });
        });
      }

      app.use('/api', (req: express.Request, res: express.Response) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.status(404).json({
          error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
          code: 'API_ROUTE_NOT_FOUND'
        });
      });
      app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
        if (!res.headersSent) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.status(err?.status || 500).json({
            error: err?.message || 'Express Plugin Middleware Error',
            code: err?.code || 'SERVER_MIDDLEWARE_ERROR'
          });
        } else {
          next(err);
        }
      });
      server.middlewares.use(app);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), searchEngineApiPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

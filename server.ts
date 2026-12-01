/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Production Full-Stack Server
 */

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createSearchApiRouter } from './src/server/engineApi';
import { createArchiveDownloadRouter } from './hiDownloadRouter';
import { createGoogleDriveRouter } from './hiDriveRouter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(createArchiveDownloadRouter());

app.use('/api', (_req, res, next) => {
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

// Mount Search Engine API Router with initialization safety net
try {
  app.use('/api', createSearchApiRouter());
} catch (initErr: any) {
  console.error('[HI Production API Init Error]', initErr);
  app.use('/api', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(503).json({
      error: initErr?.message || 'Backend API initialization failure',
      code: 'API_INIT_FAILED'
    });
  });
}

// Explicit /api catch-all so production SPA fallback never serves index.html to /api calls
app.all('/api/*', (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(404).json({
    error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    code: 'API_ROUTE_NOT_FOUND'
  });
});

// Serve static build assets if available
const distPath = path.resolve(__dirname, 'dist');
app.use(express.static(distPath));

// Fallback to index.html for SPA routing
app.get('*', (_req, res) => {
  res.sendFile(path.resolve(distPath, 'index.html'), (err) => {
    if (err) {
      res.sendFile(path.resolve(__dirname, 'index.html'));
    }
  });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (!res.headersSent) {
    res.status(err?.status || 500).json({
      error: err?.message || 'Internal Server Error',
      code: err?.code || 'INTERNAL_SERVER_ERROR'
    });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[HI 3.0] Universal Search Intelligence Engine listening on port ${PORT}`);
});

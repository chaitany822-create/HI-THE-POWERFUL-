import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

const ALLOWED_META_FILES = new Set([
  'HI_3.0_PARTS_SHA256.txt',
  'HI_3.0_PARTS_RECONSTRUCTION.txt',
]);

export function createArchiveDownloadRouter() {
  const router = express.Router();

  const serveDownloaderHtml = (_req: Request, res: Response) => {
    const htmlPath = path.resolve(process.cwd(), 'hi-parts-download.html');
    if (!fs.existsSync(htmlPath)) {
      res.status(404).type('text/plain').send('Downloader page not found at /app/applet/hi-parts-download.html');
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(htmlPath);
  };

  router.get('/hi-parts-download', serveDownloaderHtml);
  router.get('/hi-parts-download.html', serveDownloaderHtml);

  router.get('/hi-source-part/:number', (req: Request, res: Response) => {
    const rawNum = String(req.params.number || '').trim();
    if (!/^[1-9]$/.test(rawNum)) {
      res.status(400).type('text/plain').send('Invalid part number. Supported part numbers are 1 through 9 only.');
      return;
    }

    const fileName = `HI_3.0_SOURCE.part00${rawNum}`;
    const filePath = path.resolve(process.cwd(), fileName);

    if (!fs.existsSync(filePath)) {
      res.status(404).type('text/plain').send(`Source archive part not found: ${fileName}`);
      return;
    }

    const stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      res.status(404).type('text/plain').send(`Invalid archive part target: ${fileName}`);
      return;
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const stream = fs.createReadStream(filePath);
    stream.on('error', (err) => {
      if (!res.headersSent) {
        res.status(500).type('text/plain').send(`Failed to stream ${fileName}: ${err.message}`);
      } else {
        res.destroy(err);
      }
    });
    stream.pipe(res);
  });

  const serveZipWithRanges = (fileName: string, req: Request, res: Response) => {
    const filePath = path.resolve(process.cwd(), fileName);
    if (!fs.existsSync(filePath)) {
      res.status(404).type('text/plain').send(`Archive not found: ${fileName}`);
      return;
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    const stream = fs.createReadStream(filePath);
    stream.on('error', (err) => {
      if (!res.headersSent) {
        res.status(500).type('text/plain').send(`Failed to stream ${fileName}: ${err.message}`);
      } else {
        res.destroy(err);
      }
    });
    stream.pipe(res);
  };

  router.get('/hi-complete-source.zip', (req: Request, res: Response) => {
    serveZipWithRanges('HI_3.0_COMPLETE_SOURCE.zip', req, res);
  });

  router.get('/hi-complete-source-989.zip', (req: Request, res: Response) => {
    serveZipWithRanges('HI_COMPLETE_SOURCE_989.zip', req, res);
  });

  router.get('/hi-complete-source-989-manifest.json', (_req: Request, res: Response) => {
    const fileName = 'HI_COMPLETE_SOURCE_989_MANIFEST.json';
    const filePath = path.resolve(process.cwd(), fileName);
    if (!fs.existsSync(filePath)) {
      res.status(404).type('text/plain').send(`Manifest not found: ${fileName}`);
      return;
    }
    const stat = fs.statSync(filePath);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(filePath).pipe(res);
  });

  router.get('/hi-parts-meta/:filename', (req: Request, res: Response) => {
    const fileName = String(req.params.filename || '').trim();
    if (!ALLOWED_META_FILES.has(fileName)) {
      res.status(404).type('text/plain').send('Requested verification file is not available.');
      return;
    }

    const filePath = path.resolve(process.cwd(), fileName);
    if (!fs.existsSync(filePath)) {
      res.status(404).type('text/plain').send(`Verification file missing on disk: ${fileName}`);
      return;
    }

    const stat = fs.statSync(filePath);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(filePath).pipe(res);
  });

  return router;
}

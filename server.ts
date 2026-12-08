import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { AuthService } from './server/auth/authService.ts';
import { TenantCache } from './server/cache/cacheLayer.ts';
import { createDatabase } from './server/db/database.ts';
import { Harness2Engine } from './server/harness2/harnessEngine.ts';
import { AsyncWriteQueue } from './server/queue/writeQueue.ts';
import { createApiRouter } from './server/routes/api.ts';

export async function createAppServer(options?: { dbPath?: string; skipVite?: boolean }) {
  const db = createDatabase(options?.dbPath);
  const cache = new TenantCache(500, 30_000);
  const writeQueue = new AsyncWriteQueue(4, 250);
  const authService = new AuthService(db);
  const harnessEngine = new Harness2Engine(db);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', createApiRouter({ db, cache, writeQueue, authService, harnessEngine }));

  if (!options?.skipVite) {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          res.sendFile(indexHtml);
        } else {
          res.status(404).send('Build output not found.');
        }
      });
    }
  }

  return { app, db, cache, writeQueue, authService, harnessEngine };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isMainModule) {
  const PORT = Number(process.env.PORT || 3000);
  createAppServer().then(({ app }) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Siteworks server listening on http://0.0.0.0:${PORT}`);
    });
  });
}

import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { createWorshipDatabase } from './server/db.js';
import { createPresentationHub } from './server/realtime.js';
import { createApiRouter } from './server/apiRoutes.js';
import { createAiRouter } from './server/aiRoutes.js';

export async function createAppServer(options?: { dbPath?: string; skipVite?: boolean }) {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  const db = createWorshipDatabase(options?.dbPath);
  const hub = createPresentationHub(httpServer, db);

  // Serve generated AI assets and local uploads safely
  const uploadsDir = path.resolve(process.cwd(), 'public/uploads');
  const generatedDir = path.resolve(process.cwd(), 'public/generated');
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(generatedDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir));
  app.use('/generated', express.static(generatedDir));

  app.use('/api', createApiRouter(db, hub));
  app.use('/api/ai', createAiRouter(db));

  if (!options?.skipVite) {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
          allowedHosts: true,
          ws: {
            server: httpServer,
            path: '/__vite_hmr',
          },
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return { app, httpServer, db, hub };
}

// Start server when executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(process.cwd(), 'server.ts');
if (isMain) {
  const PORT = Number(process.env.PORT || 3000);
  createAppServer().then(({ httpServer }) => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`GENDEV WORSHIPME server listening on http://0.0.0.0:${PORT}`);
    });
  });
}

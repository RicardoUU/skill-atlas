import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { actionsRouter } from './routes/actions.js';
import { exploreRouter } from './routes/explore.js';
import { skillsRouter } from './routes/skills.js';
import { sourcesRouter } from './routes/sources.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CreateAppOptions {
  serveWeb?: boolean;
  port?: number;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  const extraPort = options.port ? [options.port] : [];
  const allowedOrigins = new Set<string>([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3847',
    'http://127.0.0.1:3847',
    ...extraPort.flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`]),
  ]);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`CORS origin not allowed: ${origin}`));
        }
      },
    })
  );
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'local-skill-manager', time: new Date().toISOString() });
  });

  app.use('/api', skillsRouter);
  app.use('/api/actions', actionsRouter);
  app.use('/api/sources', sourcesRouter);
  app.use('/api/explore', exploreRouter);

  // Serve built frontend in production
  const webDistCandidates = [
    path.resolve(__dirname, '../../web'),
    path.resolve(__dirname, '../../../dist/web'),
    path.resolve(process.cwd(), 'dist/web'),
  ];
  const webDist = webDistCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

  const shouldServeWeb = options.serveWeb ?? process.env.NODE_ENV === 'production';
  if (shouldServeWeb && webDist) {
    app.use(express.static(webDist));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    const status = /not found/i.test(message)
      ? 404
      : /rate limit/i.test(message)
        ? 429
        : /read-only|outside allowed|invalid|required|already exists|already configured|cannot|exceeds|exceeded|unsupported/i.test(
              message
            )
          ? 400
          : 500;
    res.status(status).json({ error: message });
  });

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const port = Number(process.env.PORT || 3847);
  const host = '127.0.0.1';
  const app = createApp();
  app.listen(port, host, () => {
    console.log(`[skill-manager] API listening at http://${host}:${port}`);
  });
}

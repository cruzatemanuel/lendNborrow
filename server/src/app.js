import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { PORT, COOKIE_SECRET } from './config/env.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import itemsRouter from './routes/items.js';
import requestsRouter from './routes/requests.js';
import analyticsRouter from './routes/analytics.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Built React SPA directory (served exclusively instead of repo root)
const clientDistDir = path.resolve(__dirname, '../../client/dist');
const spaIndexPath = path.join(clientDistDir, 'index.html');

const app = express();

// Core middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser(COOKIE_SECRET));

// API routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/items', itemsRouter);
app.use('/api/requests', requestsRouter);
app.use('/api/analytics', analyticsRouter);

// 404 for unhandled API calls
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});

// Serve static frontend build assets ONLY from client/dist
app.use(express.static(clientDistDir));

// SPA fallback: serve client/dist/index.html for all non-/api/* GET requests
// (React Router handles clean and legacy .html URLs while preserving hash fragments & query params)
app.get('*', (req, res, next) => {
  if (!fs.existsSync(spaIndexPath)) {
    return res.status(503).json({
      error: 'Frontend build not found (client/dist/index.html). Run `npm run build` first.'
    });
  }
  res.sendFile(spaIndexPath, (err) => {
    if (err && !res.headersSent) {
      if (err.code === 'ENOENT') {
        return res.status(503).json({
          error: 'Frontend build not found (client/dist/index.html). Run `npm run build` first.'
        });
      }
      next(err);
    }
  });
});

// 404 for non-GET, non-/api/* requests
app.use((req, res) => {
  res.status(404).send('404 Not Found');
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'An unexpected server error occurred.'
  });
});

// Boot server if executed directly
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`\nlendNborrow server running at http://localhost:${PORT}`);
    console.log(`Health check endpoint: http://localhost:${PORT}/api/health\n`);
  });
}

export default app;


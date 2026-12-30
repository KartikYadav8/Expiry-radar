import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import scanDateHandler from './api/scan-date.js';

/**
 * Dev-only Vite middleware that mounts api/scan-date.js at /api/scan-date
 * so plain `npm run dev` runs both the frontend and Gemini Vision OCR locally
 * using GEMINI_API_KEY from .env.local (never bundled into client JS).
 */
function localScanApiPlugin() {
  return {
    name: 'local-scan-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/scan-date', (req, res) => {
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('error', () => {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Failed to read request body.' }));
        });
        req.on('end', async () => {
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const vercelReq = {
            method: req.method,
            headers: req.headers,
            body: rawBody,
          };
          const vercelRes = {
            statusCode: 200,
            setHeader(k, v) {
              res.setHeader(k, v);
              return vercelRes;
            },
            status(code) {
              vercelRes.statusCode = code;
              res.statusCode = code;
              return vercelRes;
            },
            json(payload) {
              if (!res.headersSent) {
                res.setHeader('Content-Type', 'application/json');
              }
              res.end(JSON.stringify(payload));
              return vercelRes;
            },
          };

          try {
            await scanDateHandler(vercelReq, vercelRes);
          } catch (err) {
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
            }
            res.end(JSON.stringify({ error: err?.message || 'Local API handler error.' }));
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Load non-VITE_ env vars (like GEMINI_API_KEY) strictly into Node process.env for local dev
  const env = loadEnv(mode, process.cwd(), '');
  if (!process.env.GEMINI_API_KEY && env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  }
  if (!process.env.GEMINI_MODEL && env.GEMINI_MODEL) {
    process.env.GEMINI_MODEL = env.GEMINI_MODEL;
  }

  return {
    plugins: [react(), localScanApiPlugin()],
    server: {
      port: 5173,
      open: false,
    },
  };
});

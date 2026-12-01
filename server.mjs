import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const publicDir = path.resolve(__dirname, 'public');
const hasDistBuild = fs.existsSync(path.join(distDir, 'index.html'));
const staticDir = hasDistBuild ? distDir : publicDir;
const indexHtmlPath = hasDistBuild
  ? path.join(distDir, 'index.html')
  : path.join(__dirname, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  console.error('index.html not found. Run "npm run build" before starting the server.');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use(
  express.static(staticDir, {
    dotfiles: 'ignore',
    etag: true,
    index: hasDistBuild ? 'index.html' : false,
    setHeaders(res, filePath) {
      const ext = path.extname(filePath).toLowerCase();
      if (ext === '.wasm') {
        res.setHeader('Content-Type', 'application/wasm');
      } else if (ext === '.glb') {
        res.setHeader('Content-Type', 'model/gltf-binary');
      } else if (ext === '.gltf') {
        res.setHeader('Content-Type', 'model/gltf+json');
      } else if (ext === '.woff2') {
        res.setHeader('Content-Type', 'font/woff2');
      } else if (path.basename(filePath) === 'manifest.json') {
        res.setHeader('Content-Type', 'application/manifest+json');
      }

      const relPath = path.relative(staticDir, filePath).split(path.sep).join('/');
      if (
        relPath.startsWith('lamante/') ||
        relPath.startsWith('models/') ||
        relPath.startsWith('audio/') ||
        relPath.startsWith('images/') ||
        relPath.startsWith('lib/') ||
        relPath.startsWith('assets/') ||
        ext === '.woff2'
      ) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      } else {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

app.get('/', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(indexHtmlPath);
});

app.get('*', (req, res) => {
  if (path.extname(req.path)) {
    res.status(404).send('Not found');
    return;
  }
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(indexHtmlPath);
});

const port = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
const host = '0.0.0.0';

app.listen(port, host, () => {
  console.log(`Lamante server listening on http://${host}:${port} (serving ${hasDistBuild ? 'dist' : 'public'})`);
});

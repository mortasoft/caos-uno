import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { attachRoomWebSocketServer } from './roomServer';

const DIST_DIR = resolve(process.cwd(), 'dist');
const PORT = Number(process.env.PORT ?? 3001);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

const httpServer = createServer((req, res) => {
  const reqPath = new URL(req.url ?? '/', 'http://localhost').pathname;
  const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  let filePath = join(DIST_DIR, safeRel);

  if (!filePath.startsWith(DIST_DIR) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = join(DIST_DIR, 'index.html');
  }

  if (!existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Build not found. Run npm run build first.');
    return;
  }

  const ext = extname(filePath);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
  });
  res.end(readFileSync(filePath));
});

attachRoomWebSocketServer(httpServer, '/ws');

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`CAOS UNO server running on http://localhost:${PORT}`);
});

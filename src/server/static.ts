import { readFile } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { extname, join, resolve as resolvePath, sep } from 'node:path';
import { HttpError } from './http.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};
const PAGE_POLICY =
  "default-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'";

/** Sends a file of the built page; it never leaves webDir. */
export async function sendFile(webDir: string, path: string, res: ServerResponse): Promise<void> {
  const root = resolvePath(webDir);
  let file: string;
  try {
    file = resolvePath(join(root, decodeURIComponent(path === '/' ? '/index.html' : path)));
  } catch {
    throw new HttpError(404, 'error.notFound');
  }
  if (!file.startsWith(root + sep)) throw new HttpError(404, 'error.notFound');
  let content: Buffer;
  try {
    content = await readFile(file);
  } catch {
    if (path === '/') throw new HttpError(500, 'error.notBuilt');
    throw new HttpError(404, 'error.notFound');
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'content-security-policy': PAGE_POLICY,
    'x-content-type-options': 'nosniff',
  });
  res.end(content);
}

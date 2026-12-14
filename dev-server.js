// 로컬 확인용 서버(배포에는 쓰이지 않음): 정적 파일 + /api/auth/* 를 Vercel과 같은 방식으로 처리합니다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { handle } from './lib/handler.js';
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.js': 'text/javascript', '.json': 'application/json' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/auth/')) {
    req.url = `/api/auth?route=${u.pathname.slice('/api/auth/'.length)}&${u.searchParams}`;
    return handle(req, res, u.pathname.slice('/api/auth/'.length));
  }
  const f = path.join(process.cwd(), decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  fs.readFile(f, (e, data) => {
    if (e) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); res.end(data);
  });
}).listen(process.env.PORT || 3000, () => console.log('dev on', process.env.PORT || 3000));

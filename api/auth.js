// Vercel 서버 함수 입구: /api/auth/<경로> 요청이 vercel.json 재작성 규칙으로 여기 들어옵니다.
import { handle } from '../lib/handler.js';

export default async function auth(req, res) {
  const url = new URL(req.url, 'http://x');
  const route = (url.searchParams.get('route') || '').replace(/^\/+|\/+$/g, '');
  return handle(req, res, route);
}

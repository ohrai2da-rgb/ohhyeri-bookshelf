// 데이터베이스 연결(서버 함수 전용 계정 passkey_api). 접속 정보는 Vercel 환경 변수에만 있고 코드에는 없습니다.
// DATABASE_URL에는 접속 주소 후보를 공백으로 여러 개 적을 수 있고, 처음 연결되는 주소를 씁니다.
import pg from 'pg';

let pool, picking;
const make = (cs) => new pg.Pool({
  connectionString: cs,
  ssl: cs.includes('localhost') ? false : { rejectUnauthorized: false },
  max: 3, connectionTimeoutMillis: 6000,
});
async function getPool() {
  if (pool) return pool;
  if (!picking) picking = (async () => {
    const list = String(process.env.DATABASE_URL || '').split(/\s+/).filter(Boolean);
    if (!list.length) throw new Error('DATABASE_URL is not set');
    let lastErr;
    for (const cs of list) {
      const p = make(cs);
      try { await p.query('select 1'); pool = p; return p; }
      catch (e) { lastErr = e; await p.end().catch(() => {}); console.error('db candidate failed:', e.code || e.message); }
    }
    picking = null; throw lastErr;
  })();
  return picking;
}
export const q = async (text, params) => (await getPool()).query(text, params);
export const one = async (text, params) => (await q(text, params)).rows[0] || null;

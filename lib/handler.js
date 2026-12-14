// 과제 8: 패스키(WebAuthn) 인증 서버 — 모든 경로가 이 파일 하나를 지납니다.
//   POST /api/auth/register/options  등록용 질문 만들기
//   POST /api/auth/register/verify   등록 확인 → 공개키 저장
//   POST /api/auth/register/cancel   등록 취소 → 질문 폐기
//   POST /api/auth/login/options     로그인용 질문 만들기
//   POST /api/auth/login/verify      서명 확인 → 세션 발급
//   POST /api/auth/logout            세션 폐기
//   GET  /api/auth/me                지금 누구로 들어와 있는지
//   GET  /api/auth/private           비공개 자료 조회(세션 필요)
//   POST /api/auth/private           요청 본문의 user 값은 무시하고 내 자료만
//   GET  /api/auth/passkeys          내 패스키 목록(이름·날짜·저장된 공개키)
//   POST /api/auth/passkeys/delete   내 패스키 하나 지우기
import crypto from 'node:crypto';
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { q, one } from './db.js';
import { seedItemsFor } from './seed.js';

const RP_NAME = "OH Hyeri's Bookshelf";
const CHALLENGE_TTL_MIN = 5;
const SESSION_HOURS = 8;
const SESSION_COOKIE = 'pk_session';

// 패스키를 쓸 수 있는 주소(이 주소에서 만든 패스키만 인정)
function originInfo(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const hostname = host.split(':')[0];
  const allowed =
    hostname === 'ohhyeri-bookshelf-private.vercel.app' ||
    hostname === 'ohhyeri-bookshelf.vercel.app' ||
    /^ohhyeri-bookshelf(-private)?-[a-z0-9-]+-ohrai2da-rgb\.vercel\.app$/.test(hostname) ||
    (hostname === 'localhost' && process.env.ALLOW_LOCALHOST === '1');
  if (!allowed) return null;
  const proto = hostname === 'localhost' ? 'http' : 'https';
  return { rpID: hostname, origin: `${proto}://${host}` };
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const mask = (v) => (v ? `${v.slice(0, 4)}…(가림)` : null);

function readCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function setCookie(res, name, value, maxAgeSec, secure) {
  const attrs = [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSec}`];
  if (secure) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') { try { return JSON.parse(req.body || '{}'); } catch { return {}; } }
    return req.body || {};
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

// 세션 쿠키 → 사용자. 쿠키 값은 해시로만 찾습니다.
async function currentUser(req) {
  const token = readCookies(req)[SESSION_COOKIE];
  if (!token) return { user: null, token: null };
  const row = await one(
    `select u.id, u.username from passkey.sessions s join passkey.users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()`, [sha256(token)]);
  return { user: row, token };
}

async function startSession(res, userId, secure) {
  const token = b64url(crypto.randomBytes(32));
  await q(`insert into passkey.sessions(token_hash, user_id, expires_at)
           values ($1, $2, now() + ($3 || ' hours')::interval)`, [sha256(token), userId, String(SESSION_HOURS)]);
  setCookie(res, SESSION_COOKIE, token, SESSION_HOURS * 3600, secure);
  return token;
}

// 받은 응답 안의 질문(challenge) 값을 꺼내, 서버에 보관된 것과 맞으면 그 자리에서 지웁니다(한 번만 통과).
async function consumeChallenge(response, flow) {
  let challenge;
  try {
    const clientData = JSON.parse(Buffer.from(response.response.clientDataJSON, 'base64url').toString('utf8'));
    challenge = clientData.challenge;
  } catch { return null; }
  if (!challenge) return null;
  return one(
    `delete from passkey.challenges where challenge = $1 and flow = $2 and expires_at > now() returning *`,
    [challenge, flow]);
}

// 어떤 관리자/기기에 저장됐는지(aaguid로 판별, 모르면 '알 수 없음')
const PROVIDERS = {
  'ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4': 'Google 비밀번호 관리자',
  'fbfc3007-154e-4ecc-8c0b-6e020557d7bd': 'iCloud 키체인',
  'dd4ec289-e01d-41c9-bb89-70fa845d4bf2': 'iCloud 키체인(관리형)',
  '08987058-cadc-4b81-b6e1-30de50dcbe96': 'Windows Hello',
  '9ddd1817-af5a-4672-a2b9-3e3dd95000a9': 'Windows Hello',
  '6028b017-b1d4-4c02-b4b3-afcdafc96bb2': 'Windows Hello',
  '53414d53-554e-4700-0000-000000000000': 'Samsung Pass',
  'adce0002-35bc-c60a-648b-0b25f1f05503': 'Chrome(Mac)',
  'b5397666-4885-aa6b-cebf-e52262a439a9': 'Chrome(기기)',
  'bada5566-a7aa-401f-bd96-45619a55120d': '1Password',
  'd548826e-79b4-db40-a3d8-11116f7e8349': 'Bitwarden',
  'd3452668-01fd-4c12-926c-83a4204853aa': 'Microsoft 비밀번호 관리자',
  'cb69481e-8ff7-4039-93ec-0a2729a154a8': 'YubiKey(보안 키)',
  'ee882879-721c-4913-9775-3dfcce97072a': 'YubiKey(보안 키)',
};
function provider(row) {
  const name = PROVIDERS[row.aaguid];
  if (name) return name;
  if (row.transports?.includes('usb') || row.transports?.includes('nfc')) return '보안 키';
  if (row.backed_up) return '클라우드 동기화 관리자(이름 미확인)';
  return '이 기기 자체';
}
function passkeyView(r, withKey) {
  const v = {
    id: r.id, idShort: `${r.id.slice(0, 8)}…`, name: r.name,
    createdAt: r.created_at, lastUsedAt: r.last_used_at,
    storedIn: provider(r), synced: r.backed_up, transports: r.transports,
  };
  if (withKey) v.storedPublicKey = { format: 'COSE (base64url)', value: b64url(r.public_key), bytes: r.public_key.length };
  return v;
}

const USERNAME_RE = /^[a-z0-9][a-z0-9-]{1,23}$/;
const cleanName = (s, fallback) => (String(s || '').replace(/[<>]/g, '').trim().slice(0, 30) || fallback);

export async function handle(req, res, route) {
  const info = originInfo(req);
  if (!info) return send(res, 400, { error: '허용되지 않은 주소에서 온 요청입니다.' });
  const secure = info.origin.startsWith('https://');
  const method = req.method;

  try {
    if (route === 'health' && method === 'GET') {
      const r = await one('select count(*)::int as users from passkey.users');
      return send(res, 200, { ok: true, db: 'connected', users: r.users });
    }

    // ── 등록: 질문 만들기 ─────────────────────────────
    if (route === 'register/options' && method === 'POST') {
      const body = await readBody(req);
      const { user } = await currentUser(req);
      let username, webauthnUserId, exclude = [], userId = null;
      if (user) {                                   // 로그인한 상태 → 내 계정에 패스키 추가
        const u = await one('select * from passkey.users where id=$1', [user.id]);
        username = u.username; webauthnUserId = u.webauthn_user_id; userId = u.id;
        exclude = (await q('select id, transports from passkey.credentials where user_id=$1', [u.id])).rows;
      } else {                                      // 처음 등록 → 새 계정 이름
        username = String(body.username || '').trim().toLowerCase();
        if (!USERNAME_RE.test(username))
          return send(res, 400, { error: '계정 이름은 영어 소문자·숫자·하이픈 2~24자로 적어 주세요.' });
        const exists = await one('select id from passkey.users where username=$1', [username]);
        if (exists) return send(res, 409, { error: '이미 있는 계정입니다. 그 계정의 패스키로 들어간 뒤 패스키를 추가하세요.' });
        webauthnUserId = b64url(crypto.randomBytes(16));
      }
      const options = await generateRegistrationOptions({
        rpName: RP_NAME, rpID: info.rpID,
        userName: username, userDisplayName: username,
        userID: Buffer.from(webauthnUserId, 'base64url'),
        attestationType: 'none',
        excludeCredentials: exclude.map((c) => ({ id: c.id, transports: c.transports })),
        authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
        timeout: CHALLENGE_TTL_MIN * 60 * 1000,
      });
      await q(`insert into passkey.challenges(challenge, flow, user_id, pending_username, expires_at)
               values ($1,'register',$2,$3, now() + ($4 || ' minutes')::interval)`,
        [options.challenge, userId, userId ? null : `${username}|${webauthnUserId}`, String(CHALLENGE_TTL_MIN)]);
      return send(res, 200, { options, addingTo: user ? user.username : null });
    }

    // ── 등록: 취소 → 보관하던 질문을 지움(계정·패스키는 만들어지지 않음) ──
    if (route === 'register/cancel' && method === 'POST') {
      const body = await readBody(req);
      const r = await q(`delete from passkey.challenges where challenge=$1 and flow='register'`, [String(body.challenge || '')]);
      return send(res, 200, { cancelled: true, discardedChallenges: r.rowCount, savedCredentials: 0 });
    }

    // ── 등록: 확인 → 공개키 저장 ───────────────────────
    if (route === 'register/verify' && method === 'POST') {
      const body = await readBody(req);
      const response = body.response;
      if (!response?.response?.clientDataJSON) return send(res, 400, { error: '등록 응답이 비어 있습니다.' });
      const ch = await consumeChallenge(response, 'register');
      if (!ch) return send(res, 400, { error: '질문이 없거나 이미 쓰였거나 만료되었습니다. 처음부터 다시 해 주세요.' });

      let v;
      try {
        v = await verifyRegistrationResponse({
          response, expectedChallenge: ch.challenge,
          expectedOrigin: info.origin, expectedRPID: info.rpID, requireUserVerification: false,
        });
      } catch (e) { return send(res, 400, { error: `등록 확인 실패: ${e.message}` }); }
      if (!v.verified) return send(res, 400, { error: '등록 확인 실패' });

      let userId = ch.user_id, username;
      if (!userId) {
        const [uname, wid] = ch.pending_username.split('|');
        const created = await one(
          `insert into passkey.users(username, webauthn_user_id) values ($1,$2)
           on conflict (username) do nothing returning id, username`, [uname, wid]);
        if (!created) return send(res, 409, { error: '그 사이에 같은 이름의 계정이 만들어졌습니다.' });
        userId = created.id; username = created.username;
        for (const it of seedItemsFor(username)) {
          await q('insert into passkey.private_items(user_id, kind, title, body) values ($1,$2,$3,$4)',
            [userId, it.kind, it.title, it.body]);
        }
      } else {
        username = (await one('select username from passkey.users where id=$1', [userId])).username;
      }

      const { credential, credentialDeviceType, credentialBackedUp, aaguid } = v.registrationInfo;
      const count = (await one('select count(*)::int n from passkey.credentials where user_id=$1', [userId])).n;
      const name = cleanName(body.name, `패스키 ${count + 1}`);
      const row = await one(
        `insert into passkey.credentials(id, user_id, public_key, counter, transports, device_type, backed_up, aaguid, name)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
        [credential.id, userId, Buffer.from(credential.publicKey), credential.counter,
          credential.transports || response.response.transports || [], credentialDeviceType, credentialBackedUp, aaguid, name]);
      const { user } = await currentUser(req);
      if (!user) await startSession(res, userId, secure);
      return send(res, 200, {
        verified: true, username,
        savedOnServer: passkeyView(row, true),
        note: '서버에 저장한 것은 공개키(COSE)뿐입니다. 비밀번호도, 개인키도 저장하지 않습니다.',
      });
    }

    // ── 로그인: 질문 만들기 ───────────────────────────
    if (route === 'login/options' && method === 'POST') {
      const options = await generateAuthenticationOptions({
        rpID: info.rpID, userVerification: 'preferred', timeout: CHALLENGE_TTL_MIN * 60 * 1000,
      });
      await q(`insert into passkey.challenges(challenge, flow, expires_at)
               values ($1,'login', now() + ($2 || ' minutes')::interval)`, [options.challenge, String(CHALLENGE_TTL_MIN)]);
      return send(res, 200, { options });
    }

    // ── 로그인: 서명을 저장된 공개키로 확인 ──────────────
    if (route === 'login/verify' && method === 'POST') {
      const body = await readBody(req);
      const response = body.response;
      if (!response?.id) return send(res, 400, { error: '로그인 응답이 비어 있습니다.' });
      const ch = await consumeChallenge(response, 'login');
      if (!ch) return send(res, 400, { error: '질문이 없거나 이미 쓰였거나 만료되었습니다(같은 질문은 한 번만 통과합니다).' });
      const cred = await one('select * from passkey.credentials where id=$1', [response.id]);
      if (!cred) return send(res, 401, { error: '등록되지 않았거나 지워진 패스키입니다.' });

      let v;
      try {
        v = await verifyAuthenticationResponse({
          response, expectedChallenge: ch.challenge, expectedOrigin: info.origin, expectedRPID: info.rpID,
          credential: { id: cred.id, publicKey: new Uint8Array(cred.public_key), counter: Number(cred.counter), transports: cred.transports },
          requireUserVerification: false,
        });
      } catch (e) { return send(res, 401, { error: `서명 확인 실패: ${e.message}` }); }
      if (!v.verified) return send(res, 401, { error: '서명 확인 실패' });

      await q('update passkey.credentials set counter=$1, last_used_at=now() where id=$2',
        [v.authenticationInfo.newCounter, cred.id]);
      const user = await one('select id, username from passkey.users where id=$1', [cred.user_id]);
      const token = await startSession(res, user.id, secure);
      return send(res, 200, { verified: true, username: user.username, usedPasskey: cred.name, session: mask(token) });
    }

    // ── 로그아웃 ─────────────────────────────────────
    if (route === 'logout' && method === 'POST') {
      const token = readCookies(req)[SESSION_COOKIE];
      const r = token ? await q('delete from passkey.sessions where token_hash=$1', [sha256(token)]) : { rowCount: 0 };
      const url = new URL(req.url, 'http://x');
      // 검증용: keepCookie=1이면 브라우저 쿠키는 그대로 두어, 같은 값으로 다시 요청하면 거절되는지 볼 수 있게 함
      if (url.searchParams.get('keepCookie') !== '1') setCookie(res, SESSION_COOKIE, '', 0, secure);
      return send(res, 200, { loggedOut: true, sessionsDeleted: r.rowCount, session: mask(token) });
    }

    if (route === 'me' && method === 'GET') {
      const { user, token } = await currentUser(req);
      return send(res, 200, user ? { loggedIn: true, username: user.username, session: mask(token) }
                                 : { loggedIn: false, session: mask(token) });
    }

    // ── 비공개 자료: 세션의 사용자 것만 ──────────────────
    if (route === 'private') {
      const { user, token } = await currentUser(req);
      if (!user) return send(res, 401, { error: '패스키로 들어간 뒤에만 볼 수 있습니다.', session: mask(token) });
      const url = new URL(req.url, 'http://x');
      const asked = url.searchParams.get('user');
      if (method === 'GET' && asked && asked !== user.username)
        return send(res, 403, { error: '다른 계정의 비공개 자료는 읽을 수 없습니다.', you: user.username, asked });
      let ignored = null;
      if (method === 'POST') { const b = await readBody(req); ignored = b.user ?? null; }
      const items = (await q('select id, kind, title, body, created_at from passkey.private_items where user_id=$1 order by id', [user.id])).rows;
      return send(res, 200, {
        owner: user.username, count: items.length, items,
        ...(ignored !== null ? { ignoredRequestedUser: ignored, note: '요청에 적은 계정 이름은 무시하고, 세션의 계정 자료만 돌려줍니다.' } : {}),
      });
    }

    if (route === 'passkeys' && method === 'GET') {
      const { user } = await currentUser(req);
      if (!user) return send(res, 401, { error: '로그인이 필요합니다.' });
      const rows = (await q('select * from passkey.credentials where user_id=$1 order by created_at', [user.id])).rows;
      return send(res, 200, { owner: user.username, count: rows.length, passkeys: rows.map((r) => passkeyView(r, true)) });
    }

    if (route === 'passkeys/delete' && method === 'POST') {
      const { user } = await currentUser(req);
      if (!user) return send(res, 401, { error: '로그인이 필요합니다.' });
      const body = await readBody(req);
      const cred = await one('select id, name from passkey.credentials where id=$1 and user_id=$2', [String(body.id || ''), user.id]);
      if (!cred) return send(res, 404, { error: '내 계정에 그런 패스키가 없습니다.' });
      const n = (await one('select count(*)::int n from passkey.credentials where user_id=$1', [user.id])).n;
      if (n <= 1) return send(res, 409, { error: '마지막 남은 패스키는 지울 수 없습니다. 지우면 이 계정에 다시 들어올 방법이 없어집니다. 새 패스키를 먼저 추가하세요.' });
      await q('delete from passkey.credentials where id=$1 and user_id=$2', [cred.id, user.id]);
      return send(res, 200, { deleted: cred.name, remaining: n - 1 });
    }

    return send(res, 404, { error: '없는 경로입니다.' });
  } catch (e) {
    console.error('auth error', route, e);
    return send(res, 500, { error: '서버 오류가 났습니다.' });
  }
}

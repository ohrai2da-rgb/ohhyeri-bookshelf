-- 과제 8: 패스키로 잠근 비공개 서재
-- 모든 표는 'passkey' 스키마에 둡니다. 이 스키마는 Supabase의 공개 REST API(public)에 노출되지 않고,
-- 서버 함수 전용 계정(passkey_api)만 읽고 쓸 수 있습니다.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists passkey;

-- 사람(계정). 비밀번호 칸이 없습니다.
create table if not exists passkey.users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9-]{1,23}$'),
  webauthn_user_id text not null unique,          -- 기기에 넘기는 무작위 사용자 식별자(base64url)
  created_at timestamptz not null default now()
);

-- 등록된 패스키. 저장하는 것은 공개키뿐입니다(개인키는 기기 밖으로 나오지 않음).
create table if not exists passkey.credentials (
  id text primary key,                            -- 패스키 ID(base64url)
  user_id uuid not null references passkey.users(id) on delete cascade,
  public_key bytea not null,                      -- COSE 형식 공개키
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_type text,                               -- singleDevice | multiDevice
  backed_up boolean not null default false,
  aaguid text,                                    -- 어느 관리자/기기에 저장됐는지 알려 주는 번호
  name text not null,                             -- 사람이 알아볼 수 있는 이름
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists credentials_user_idx on passkey.credentials(user_id);

-- 일회용 질문(challenge). 5분 뒤 만료, 한 번 쓰면 바로 지웁니다.
create table if not exists passkey.challenges (
  challenge text primary key,
  flow text not null check (flow in ('register','login')),
  user_id uuid references passkey.users(id) on delete cascade,
  pending_username text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 로그인 세션. 쿠키 값 자체가 아니라 SHA-256 해시만 저장합니다.
create table if not exists passkey.sessions (
  token_hash text primary key,
  user_id uuid not null references passkey.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 비공개 서재 자료(모두 만들어 넣은 예시 내용).
create table if not exists passkey.private_items (
  id bigserial primary key,
  user_id uuid not null references passkey.users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists private_items_user_idx on passkey.private_items(user_id);

-- 공개 API 계정(anon·authenticated)은 이 스키마에 손댈 수 없게 막습니다.
revoke all on schema passkey from public, anon, authenticated;

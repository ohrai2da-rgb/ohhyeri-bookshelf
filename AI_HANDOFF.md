# AI_HANDOFF — 작업 인수인계

ChatGPT와 Claude가 번갈아 작업할 때 **지금 어디까지 왔는지**를 이어 받기 위한 문서입니다.
프로젝트 설명과 작업 규칙은 [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md)를 먼저 읽어 주세요.

> 마지막 업데이트: 2026-12-01 (Claude)

---

## 1. 지금까지 완료한 작업

### ChatGPT 담당

- [x] Supabase 프로젝트 생성 및 연결 안내
- [x] HTML에 Supabase 클라이언트 연결 코드 추가 안내 (`index.html` 맨 아래, 공개용 키 사용, 연결 객체 `supabaseClient`)
- [x] `connection_test` 테이블 생성
- [x] RLS 보안 정책 설정 (`connection_test` 시험용 테이블에만 적용)
  - 정책 이름: `Allow public read`
  - 동작: `SELECT` (읽기만 허용)
  - 대상 역할: `anon`
  - 조건: `USING (true)`
- [x] Console을 통한 실제 데이터 조회 테스트 성공 → 데이터 1개 조회, **status 200, error null**
- [x] ChatGPT와 Claude의 GitHub 공동 개발 환경 구축 안내

### Claude 담당

- [x] 기존 책장 웹사이트 디자인 및 코드 작성 (`index.html`: 픽셀아트 책장, 책 4권 — 안내 + 장점 3권, 장식용 책 포함)
- [x] 웹사이트 구조 분석
- [x] Vercel 연결 및 배포 상태 확인 — `main`에 올리면 자동으로 실제 사이트에 배포됨, 최근 배포 상태 READY
- [x] `PROJECT_CONTEXT.md` 및 `AI_HANDOFF.md` 작성

## 2. 현재 개발 상태

- 사이트는 Vercel에 정상 배포되어 있습니다.
- 실제 웹사이트 접속 및 책장 화면 표시는 **사용자와 ChatGPT가 확인**했습니다.
- Supabase **연결은 확인 완료**되었습니다.
- 다만 `index.html` 코드 안에는 아직 **Supabase로 데이터를 읽거나 쓰는 코드가 없습니다.**
  위의 조회 성공은 Console에 직접 입력해서 시험한 것이고, 페이지 코드에는 들어 있지 않습니다.
- 화면에 나오는 책 내용은 모두 `index.html` 안의 `INFO`에 직접 적혀 있습니다.
- 페이지 아래에 "지금 책에 적힌 문장은 시안용 예시입니다"라는 안내가 있습니다. 내용은 아직 시안입니다.

## 3. 아직 구현하지 않은 기능

- [ ] Supabase 추가 기능 — **미정** (아직 확정하지 않음)
- [ ] 책 내용을 시안에서 실제 내용으로 교체
- [ ] 근거 자료(과제 제출 기록 화면, 용어 단어장, 친구 의견 목록) 실제 이미지·자료 연결 — 지금은 글로만 적혀 있음
- [ ] 개발 확인용 `console.log('Supabase client initialized')` 정리 여부 결정

## 4. 다음 작업 시 주의사항

1. **`main`에 올리면 곧바로 실제 사이트가 바뀝니다.** 사용자 승인 없이 `main`의 코드를 바꾸지 않습니다.
2. **그림 데이터 줄(`<script id="sprites">`)을 건드리지 않습니다.** 파일을 통째로 AI에 붙여 넣으면 이 줄이 잘려 그림이 깨질 수 있습니다. 고칠 부분만 주고받습니다.
3. **Supabase 연결 객체 이름은 `supabaseClient`입니다.** 새 기능은 이 이름을 그대로 씁니다. (`supabase`는 라이브러리 이름이라 겹치지 않게 주의)
4. **새 표를 만들면 RLS를 켜고 필요한 동작만 허용합니다.** `connection_test`의 `Allow public read` 정책(누구나 읽기 가능)은 시험용 테이블에만 적용한 것입니다. 실제 기능용 표에 그대로 복사하지 말고, 표마다 필요한 규칙을 따로 정합니다.
5. **`connection_test`는 시험용 표입니다.** 실제 기능용 표는 따로 만들고, 시험용 표를 지울지는 사용자와 정합니다.
6. **Supabase 추가 기능은 미정입니다.** 사용자가 정하기 전에 AI가 먼저 기능을 만들지 않습니다.
7. **상대 AI가 작업한 내용을 임의로 삭제하지 않습니다.** 바꿔야 하면 이유를 작업 기록에 남깁니다.
8. **개인정보, 비공개 대화, 인증 정보(비밀번호, 비공개 키 등)는 기록하지 않습니다.** 공개 저장소입니다.
9. `<style>` 안에 휴대폰(600px) 규칙이 비슷하게 두 번 적혀 있습니다. 정리하고 싶으면 별도 작업으로 승인 받고 진행합니다.

## 5. ChatGPT ↔ Claude 작업 인수인계 기록

작업 완료 후 표 **맨 아래**에 한 줄을 추가합니다. 위의 기록은 지우지 않습니다.

| 날짜 | 담당 AI | 변경 사항 | 테스트 결과 | 남은 작업 |
|---|---|---|---|---|
| ~2026-11-30 | Claude | 픽셀아트 책장 웹사이트 디자인 및 `index.html` 코드 작성 | 실제 웹사이트 접속 및 책장 화면 표시: 사용자와 ChatGPT가 확인 | 책 내용 시안 → 실제 내용 교체 |
| ~2026-11-30 | ChatGPT | Supabase 프로젝트 생성·연결 안내, `index.html`에 클라이언트 연결 코드 추가 안내, `connection_test` 테이블 생성, RLS 정책 설정(`Allow public read`: SELECT, anon, USING(true) — 시험용 테이블에만), GitHub 공동 개발 환경 구축 안내 | Console에서 `connection_test` 데이터 1개 조회 성공 (status 200, error null) | Supabase 추가 기능 미정 |
| 2026-12-01 | Claude | 웹사이트 구조 분석(`index.html` 수정 없음), Vercel 연결·배포 상태 확인, `PROJECT_CONTEXT.md`·`AI_HANDOFF.md` 작성 | Vercel 최근 배포 READY, `main` 자동 배포 연결 확인 | Supabase 추가 기능 결정(사용자), 책 내용 교체 |
| 2026-12-02 | Claude | `whale-cover-preview` 브랜치: 고래·상어·범고래 책을 책 외곽선 기준으로 배경 제거해 투명 이미지(`whale-book.webp`, `shark-book.webp`, `orca-book.webp`)로 분리, `index.html`에서 세 책은 다각형 자르기 대신 이 이미지를 사용(수달 책은 기존 방식 그대로), 책 레이어에 그림자 추가. `main`은 수정하지 않음 | 실제 브라우저(Chromium)에서 4개 페이지 확인: 마우스 이동 시 배경 위치 그대로, 책만 3D로 기울어짐, 가로 스크롤 0 | 미리보기 확인 후 `main` 반영 여부 사용자 결정 |

### 기록 쓰는 법

- **날짜:** YYYY-MM-DD
- **담당 AI:** ChatGPT / Claude (사용자가 직접 한 일은 "사용자")
- **변경 사항:** 바꾼 파일과 내용을 짧게
- **테스트 결과:** 무엇을 어떻게 확인했고 결과가 어땠는지
- **남은 작업:** 이어서 할 일, 확인이 필요한 점

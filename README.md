# gift-for-team — Year End Letter

초대받은 팀원이 Google 로그인 후 선물 상자를 한 번 열어 연말 편지(일부는 기프티콘)를 받는 모바일 우선 웹앱.

- 프론트엔드: Vite + React + TypeScript + Tailwind CSS (Cloudflare Workers Static Assets 정적 SPA)
- 백엔드: Supabase (Auth Google OAuth / Postgres + RLS + RPC / private Storage)

## 1. Supabase 설정

1. 프로젝트 생성 후 **SQL Editor**에서 `supabase/schema.sql` 전체 실행 (재실행 안전).
2. 관리자 등록:
   ```sql
   insert into public.admins (email) values ('you@example.com') on conflict do nothing;
   ```
3. **Authentication → Providers**: Google 활성화(Google Cloud OAuth 클라이언트 ID/Secret 입력). **Email 가입은 비활성화** — 권한 판단이 JWT 이메일 기준이므로 Google 로만 로그인하게 둡니다.
4. **Authentication → URL Configuration**: Site URL 과 Redirect URLs 에 배포 주소(`*.workers.dev` 또는 커스텀 도메인)와 `/admin` 경로, 로컬(`http://localhost:5471/**`)을 추가.

5. **Authentication → Hooks → Before User Created**: Postgres 함수 `public.hook_allow_invited_only` 를 선택해 활성화. 초대 명단·관리자에 없는 계정은 가입이 거부되어 Auth 에 이메일·이름·사진 주소가 남지 않습니다.

## 2. 로컬 실행

```bash
cp .env.example .env   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY 입력
npm install
npm run dev
npm test               # 추첨 규칙 시뮬레이션 등 단위 테스트
npm run build
```

환경변수가 없으면 설정 안내 화면이 뜨고, 거기서 `/?demo=capsule` 등 화면 미리보기(목 데이터)를 열 수 있습니다.

## 3. Cloudflare Workers 배포

`cloudflare.config.ts` 와 `@cloudflare/vite-plugin` 으로 Workers Static Assets 정적 SPA 배포가 구성되어 있습니다(`notFoundHandling: "single-page-application"` 이 `/admin` 포함 SPA fallback 처리).

- **CLI 배포**: `.env` 에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 를 설정한 뒤 `npm run deploy` (`npm run build && cf deploy --prebuilt`)
- **Cloudflare Git 연동(Workers Builds)**: Build command `npm run build`, Deploy command `npx cf deploy --prebuilt`, Build 환경변수에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 등록

## 4. 운영 순서

`/admin` → 초대 명단 등록 → 기프티콘 업로드 → 설정(제목·메시지·선착순 인원) → 개요에서 체크리스트 확인 후 **오픈** → 종료 시 **마감**.

- 초대 명단에는 이메일만 저장합니다. 화면의 이름은 Google 프로필 이름을 씁니다.
- 명단을 먼저 등록한 뒤 링크를 공유하세요. 등록 전에 로그인한 사람은 거부되며, 등록 후 다시 로그인하면 됩니다.
- 오픈 중에는 명단·기프티콘을 변경할 수 없습니다(DB 트리거 + Storage 정책).
- 배정된 기프티콘은 언제나 삭제할 수 없습니다(FK + Storage 정책).
- 테스트 후에는 마감 → 설정 탭 **테스트 리셋**(`RESET` 입력)으로 참여 기록을 지웁니다.

## 5. 추첨 규칙 (`claim_gift()` — 서버에서만 실행)

`pg_advisory_xact_lock(7772026)` 으로 직렬화한 뒤:

1. 이미 참여했으면 기존 결과 반환(멱등)
2. `done < first_come_count` 이고 남은 기프티콘이 있으면 당첨
3. 그 외 `random() * (total - done) < remain` 이면 당첨 → 전원 참여 시 기프티콘이 정확히 소진됨
4. 당첨 시 미배정 기프티콘 중 무작위 1장 배정

클라이언트에는 결과·기프티콘 경로·라벨만 내려가며 순번·확률·남은 수량은 노출되지 않습니다. 동일 규칙의 순수 함수(`src/lib/lottery.ts`)를 Vitest 로 검증합니다.

# gift-for-team

초대된 팀원이 Google 로그인 후 선물을 열어 연말 편지와 기프티콘을 받는 이벤트 웹앱입니다.

## 1. Supabase 설정

1. **SQL Editor**에서 [`supabase/schema.sql`](supabase/schema.sql) 전체를 실행합니다.
2. 최초 관리자를 등록합니다.
   ```sql
   insert into public.admins (email) values ('you@example.com') on conflict do nothing;
   ```
3. **Authentication → Providers**에서 **Google**을 활성화하고, **Email 가입은 비활성화**합니다.
4. **Authentication → URL Configuration**의 Site URL과 Redirect URLs에 배포 주소, `/admin`, 로컬(`http://localhost:5471/**`)을 등록합니다.
5. **Authentication → Hooks → Before User Created**에서 `public.hook_allow_invited_only`를 활성화합니다.

## 2. 로컬 실행

```bash
cp .env.example .env   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY 입력
npm install
npm run dev
```

환경변수 없이 실행하면 설정 안내와 UI 미리보기 화면이 열립니다.

## 3. 배포 (Cloudflare Workers)

- **CLI**: `.env` 설정 후 `npm run deploy`
- **Git 연동**: Build `npm run build` / Deploy `npx cf deploy --prebuilt` / 환경변수에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 등록

## 4. 운영

1. `/admin`에서 **초대 명단 등록 → 기프티콘 업로드 → 설정 저장 → 오픈** 순으로 진행합니다.
2. 링크 공유 전에 초대 명단을 먼저 등록하세요. (미등록 계정은 로그인 거부)
3. 테스트 기록 초기화는 이벤트 마감 후 **설정 → 테스트 리셋**(`RESET` 입력)에서 실행합니다.

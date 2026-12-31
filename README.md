# gift-for-team

초대된 팀원이 이메일 인증번호로 로그인한 뒤 캡슐을 열어 기프티콘을 뽑는 웹앱입니다.

<p align="center">
  <img src="docs/demo.gif" width="320" alt="캡슐을 열면 당첨 결과와 기프티콘이 나오는 화면" />
</p>

## 1. Supabase 설정

1. **SQL Editor**에서 [`supabase/schema.sql`](supabase/schema.sql) 전체를 실행합니다.
2. 최초 관리자를 등록합니다.
   ```sql
   insert into public.admins (email) values ('you@example.com') on conflict do nothing;
   ```
3. **Authentication → Providers**에서 **Email**만 활성화합니다. **Confirm email**은 켜고, 인증번호는 **6자리 · 600초**로 설정합니다.
   - **SMTP**: 발송 서비스(Resend 등)를 연결합니다. Supabase 기본 메일은 팀원에게 발송되지 않습니다.
   - **Emails**: Confirm signup, Magic Link 템플릿에 [`supabase/email-otp.html`](supabase/email-otp.html)을 넣습니다.
4. **Authentication → Hooks → Before User Created**에서 `public.hook_allow_invited_only`를 활성화합니다.

## 2. 로컬 실행

```bash
cp .env.example .env   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY 입력
npm install
npm run dev
```

환경변수 없이 실행하면 설정 안내와 UI 미리보기 화면이 열립니다.

## 3. 배포 (Cloudflare Workers)

- 배포 환경변수 또는 로컬 `.env`에 `VITE_SITE_URL`을 설정합니다. 커스텀 도메인과 공유 이미지에 사용할 주소를 끝에 / 없이 입력합니다(예: `https://gift.example.com`).
- **CLI**: `.env` 설정 후 `npm run deploy`
- **Git 연동**: Build `npm run build` / Deploy `npx cf deploy --prebuilt` / 환경변수에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 등록

## 4. 운영

1. `/admin`에서 **초대 명단 등록 → 기프티콘 업로드 → 설정 저장 → 오픈** 순으로 진행합니다.
2. 링크 공유 전에 초대 명단을 먼저 등록하세요. (미등록 계정은 로그인 거부)
3. 테스트 기록 초기화는 이벤트 마감 후 **설정 → 테스트 리셋**(`RESET` 입력)에서 실행합니다.

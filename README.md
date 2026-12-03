# ruach-whiteboard

Ruach Internal Collaboration and Brainstorming Workspace

로그인과 데이터 저장은 Supabase를 사용합니다. 서버 코드는 없으며 권한은 데이터베이스의 행 수준 보안(RLS)이 검사합니다.

## 웹에서 보기

https://hain-z.github.io/ruach-whiteboard/

`main`에 병합하면 GitHub Actions(`.github/workflows/pages.yml`)가 테스트와 빌드 후 자동으로 게시합니다. 시험 운영 중이므로 실제 개인정보를 입력하지 마세요.

## Supabase 처음 설정 (프로젝트당 한 번)

1. SQL Editor에서 `supabase/migrations/20261203140000_whiteboard_schema.sql` 전체를 실행합니다.
2. Authentication의 이메일 로그인 설정에서 "Confirm email"을 끕니다. 켜 두려면 인증 메일 발송 설정(SMTP)과 Site URL 설정이 필요합니다.
3. 앱에서 가입한 뒤, `supabase/make-admin.sql`의 이메일을 본인 것으로 바꿔 SQL Editor에서 실행합니다.

다른 Supabase 프로젝트를 쓰려면 `src/config.mjs`의 URL과 publishable key를 바꿉니다. secret key는 저장소 어디에도 넣지 않습니다.

## 실행 (Windows PowerShell)

    npm install
    npm run dev

브라우저에서 http://127.0.0.1:5173 에 접속합니다. 로컬 실행도 같은 Supabase 데이터베이스를 사용합니다.

## 사용 순서

1. 가입하면 "승인 대기" 상태가 됩니다. 관리자가 "회원 승인 관리"에서 승인합니다.
2. 관리자가 작업공간과 보드를 만듭니다.
3. 보드의 "참여자 관리"에서 승인된 회원에게 편집자 또는 열람자 역할을 배정합니다.

## 검증

    npm test
    npm run build

`tests/schema.test.mjs`는 메모리 안의 Postgres(PGlite)에 실제 마이그레이션을 적용해 권한 규칙을 검사합니다. 실제 Supabase의 인증과 실시간 전달은 검사하지 않습니다.

## 구조

- `src/api.mjs`: Supabase 호출
- `src/data.ts`: 타입, 클라이언트, 실시간 갱신
- `src/components/`: 화면
- `shared/identity.mjs`: 가입 입력 검증
- `supabase/`: 데이터베이스 SQL
- `docs/`: 이전 구성의 기록

## 남은 과제

약관 문구는 초안입니다. 비밀번호 재설정, 이메일 인증, 가입 남용 방지, 개인정보 보유 기간 확정이 필요합니다.

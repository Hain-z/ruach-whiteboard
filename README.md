# ruach-whiteboard

Ruach Internal Collaboration and Brainstorming Workspace

현재 버전은 **서버와 Supabase 없이 브라우저만으로 동작하는 로컬 미리보기**입니다.

## 웹에서 보기

https://hain-z.github.io/ruach-whiteboard/

`main`에 병합하면 GitHub Actions(`.github/workflows/pages.yml`)가 테스트와 빌드 후 자동으로 게시합니다. 누구나 접속할 수 있는 시험용 사이트이므로 실제 개인정보를 입력하지 마세요.

## 실행 (Windows PowerShell)

    npm install
    npm run dev

브라우저에서 http://127.0.0.1:5173 에 접속합니다. 환경 변수나 키는 필요 없습니다.

## 사용 순서

1. 이메일로 가입합니다. 처음 가입한 계정은 자동으로 승인된 관리자가 됩니다. 인증 메일은 보내지 않으며, 약관 문구는 초안입니다.
2. 로그인 후 작업공간과 보드를 만듭니다.
3. 다른 회원을 시험하려면 새 탭에서 가입하고, 관리자 탭의 "회원 승인 관리"에서 승인한 뒤 보드의 "참여자 관리"에서 역할을 배정합니다. 로그인 상태는 탭마다 따로 유지됩니다.

## 한계

- 데이터는 접속한 브라우저의 localStorage에만 저장됩니다. 다른 PC나 브라우저와 공유되지 않고, 사이트 데이터를 지우면 사라집니다.
- 권한 검사는 화면 동작을 확인하기 위한 것이며 보안 장치가 아닙니다. 개발자 도구로 데이터를 바꿀 수 있으므로 실제 개인정보를 넣거나 이 상태로 공개 배포하지 마세요.

## 검증

    npm test
    npm run build

## 구조

- `src/store.mjs`: 데이터 저장과 권한 규칙 (서버를 붙일 때 교체할 부분)
- `src/data.ts`: 타입, 세션, 탭 간 동기화
- `src/components/`: 화면
- `shared/identity.mjs`: 가입 입력 검증, 비밀번호 해시
- `supabase/migrations/`, `docs/`: 이전 Supabase 구성의 참고 자료 (현재 실행에는 쓰지 않음)

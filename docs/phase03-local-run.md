# Ruach Whiteboard Phase 03 — 로컬 실행 및 검증
> 이전 Supabase 구성의 기록입니다. 현재 실행 방법은 README.md를 보세요.

대상 프로젝트 xrilonxrcsxnrfvmhfdx 전용. Youth Beta 변경 없음. 외부 배포 없음.
## Windows PowerShell
cd C:\Ruach\ruach-whiteboard
git pull --ff-only origin main
npm install
npm test
npm run build
Copy-Item .env.example .env.local
code .env.local
Supabase Whiteboard Dashboard > Settings > API Keys에서 publishable key와 secret key를 복사하여 각각 VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY에 넣는다. URL은 변경하지 않는다. Secret은 로컬 운영자만 보유하며 브라우저 VITE_ 변수, GitHub, 메신저, 화면 캡처에 넣지 않는다. .env.local은 gitignore 대상. 테스트 후 필요 시 secret을 회전한다.
npm run dev
브라우저 http://127.0.0.1:5173 로 접속 (localhost 대신 127.0.0.1). npm run preview에서는 가입 API가 작동하지 않는다. --host 0.0.0.0 금지.
## 첫 관리자
가입 화면에서 실제 이메일 없이 이름/생년월일/전화 뒤 네 자리/비밀번호/확인/동의 입력. 발급된 rw- ID를 별도로 안전하게 저장. 현재 최초 관리자는 자동 등록되지 않는다. 운영자가 DB에서 정확한 계정 UUID와 가입 정보를 확인한 후 SQL Editor에서 아래 두 명령을 한 트랜잭션으로 수행한다. UUID는 실제 본인 계정으로 대체. 비밀번호는 공유하지 않는다.
```sql
begin;
insert into ruach_private.workspace_creators(user_id) values ('<VERIFIED_UUID>') on conflict do nothing;
update public.beta_accounts set approval_status='approved',approved_by=user_id where user_id='<VERIFIED_UUID>' and approval_status='pending';
commit;
```
로그인 후 승인 상태 새로고침. 공간 생성 후 보드 생성. 승인 관리에서 별도 가입한 테스트 회원 승인 후 보드 참여자 관리에서 UUID와 역할 배정. 회원 승인과 보드 접근은 분리된다.
## 검증
npm test는 의존성 없는 identity 및 logic 테스트. npm run build는 TypeScript와 Vite. 브라우저 회원가입/로그인, 실제 인증 주소 수락, DB 데이터, RLS, 두 브라우저 버전 충돌, 이동/색상/연결/논리삭제를 확인한다. 관리자/편집자/열람자/미승인 별 검증 필요.
로컬 전용 가입 API: 서버 secret, 내부 합성 인증 주소, 가입 실패 시 보상 삭제, 속도 제한. Auth와 계정 저장은 원자적 트랜잭션이 아니므로 실패 시 운영자 정합성 점검 필요. 이메일 복구/비밀번호 분실 처리 미구현. 실제 배포 전 가입 남용 방지, 개인정보 안내 및 보유기간, 보호자 동의 대상 여부, 관리자 권한 관리, 다중 세션/Realtime, 의존성 lockfile 생성 및 감사 필요. 로컬 가입 서버를 외부에 노출하지 않는다. 소셜 연동은 UUID 유지 방식으로 추후 검증 필요.

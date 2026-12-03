# Ruach Whiteboard — Phase 02 개발 명세 및 검증 기록
기준일: 2026-12-03 KST. 대상: Ruach Whiteboard (xrilonxrcsxnrfvmhfdx) only. Ruach Youth Beta 미변경.

## MVP 범위 및 관계
- profiles: auth.users 1:1, 본인 읽기/작성/수정. 협업자 표시명 조회 방식은 별도 구현 필요.
- workspaces: owner_id로 소유자 결정. ruach_private.workspace_creators에 운영자가 등록한 사용자만 신규 공간 생성.
- workspace_members: 사용자별 pending/active/revoked. 소유자만 상태 변경.
- boards: workspace 1:N, 소유자만 생성/제목 변경/아카이브.
- board_members: workspace_members 및 boards에 복합 FK, editor/viewer. 소유자만 부여/변경/삭제.
- notes: board 1:N, 위치/크기/색상/내용/종류/버전/작성·수정자/논리삭제.
- connections: 동일 보드의 두 note에 복합 FK, 자기연결 및 중복 활성 방향 간선 차단, 활성 끝점 검증 트리거.
- invitations: 소유자 전용 이메일/역할/만료/상태 기록. 이메일 전송·초대 수락·사용자 매핑 자동화 미구현. 현재 DB 운영자가 인증 계정 UUID를 확인하고 소유자가 멤버십 및 보드 역할 등록.
- activity_logs: 메모/연결 변경 트리거 기록, 소유자 열람. 전체 보안 감사 로그는 아님.
- board_snapshots: 소유자 전용 JSON 스냅샷 저장. 자동 생성/복원 미구현.
- private creator allowlist: RLS 기본 차단, client grant 없음.

## 권한 및 보안
비로그인 public 데이터 접근 금지. 로그인해도 소유자 또는 활성 멤버이며 보드에 배정되어야 읽기 가능. 편집자는 notes/connections 작성·수정(논리삭제 포함). 열람자는 읽기만. 소유자는 자신의 공간과 보드 관리. 아카이브된 보드는 비소유자 접근 제한, 편집 불가. 변경 가능한 컬럼만 명시적 grant. 보안 helper는 비노출 ruach_private, 고정 search_path, 현재 auth.uid() 기준. service_role/secret은 브라우저 금지. 공개 웹 배포 금지(승인 전). 신규 Auth 가입 정책/이메일 검증/최초 소유자 등록은 Phase 03 필요.

## 편집 계약
notes update는 읽었던 version=N으로 조건을 걸고 version=N+1을 제출한다. 예: supabase.from('notes').update({content,version:N+1}).eq('id',id).eq('version',N).select(). RLS/충돌로 0행 또는 SQLSTATE 40001 NOTE_VERSION_CONFLICT 발생 시 최신값 조회, 사용자 초안 유지, 재시도 또는 취소. 자동 덮어쓰기 금지. 실제 다중 세션 경쟁 및 연결선 동시 변경은 미검증. 연결선 자체 버전 없음. 삭제된 메모 및 연결선은 화면에서 숨기고 삭제된 메모와 연결된 활성 연결선도 숨긴다. 논리삭제 변경을 구독한다. 물리 삭제는 앱 사용자에게 금지(보드 멤버십 제거 제외).

## Realtime
supabase_realtime publication: boards, notes, connections. 브라우저는 인증 후 board_id 필터로 notes/connections INSERT/UPDATE 구독, boards는 id 필터 사용. 구독 완료 후 서버 재조회, 재접속/권한취소 시 화면 및 캐시 정리. 최신 버전보다 낮은 이벤트 무시. 삭제 이벤트에 의존하지 않는다. 멤버십 변경/권한 해지 시 별도 재조회 필요. WebSocket 실제 전달, 접근 차단, 지연/부하, Presence/Broadcast는 미검증 또는 미구현. 공개 채널에 민감 데이터 전송 금지.

## 실제 검증 결과
SQL 트랜잭션에서 가상 auth 사용자 5명과 공간 2개 생성, authenticated/anon 역할 및 request.jwt.claim.sub 전환, 25개 assertion 모두 true, ROLLBACK. 이후 auth.users, 10 public tables, private allowlist 모두 0행 확인.
통과: owner_read_own_only, owner_create_workspace, owner_create_board, owner_manage_members, editor_read_own_only, editor_create_note, editor_update_version, stale_version_rejected, missing_version_rejected, editor_workspace_create_denied, cross_board_insert_denied, cross_board_edge_denied, hard_delete_denied, editor_cannot_manage_members, editor_create_edge, deleted_endpoint_restore_denied, viewer_read, viewer_update_denied, viewer_insert_denied, pending_read_denied, pending_insert_denied, other_owner_isolated, audit_logged, revoked_read_denied, anon_read_denied.
보안 Advisor 초기 WARN 2건(public.rls_auto_enable 실행권한), 개선 후 WARN 0, INFO 1(비공개 allowlist RLS 정책 없음, 의도적 차단). 자동 RLS event trigger 활성 유지, anon/authenticated execute false 확인. 성능 Advisor INFO 18(미사용 인덱스), 빈 DB이므로 유지. 실사용 성능 수치 없음.
마이그레이션: 20261203061152_whiteboard_initial_schema, 20261203063452_whiteboard_phase02_hardening. 두 번째는 자동 RLS 함수 실행권한 제거, creator allowlist, 버전 강제, 연결 유효성 트리거.
미검증: 실제 JWT 발급/로그인/REST API, WebSocket 2개 클라이언트, 실제 병렬 트랜잭션, 부하/지연, 모든 RLS 조합/초대 수락/스냅샷 복구, 보안 전체 침투 테스트. Phase 03에서 진행.
공식 문서: https://supabase.com/docs/guides/database/postgres/row-level-security , https://supabase.com/docs/guides/realtime/postgres-changes , https://supabase.com/docs/guides/api/securing-your-api .

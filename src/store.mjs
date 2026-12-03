// Browser-local data layer. Replaces the former Supabase database, auth and RLS.
// Permission checks below mirror the SQL policies in supabase/migrations.
// This is a prototype store: anyone with access to the browser can edit the data.
import { normalizeEmail, validateSignup, hashPassword, newSalt } from "../shared/identity.mjs";
import { nextVersion, visibleEdges } from "./logic.mjs";

// v2: accounts are identified by email. Data saved under v1 is left untouched.
export const STORAGE_KEY = "ruach-whiteboard:v2";
const TERMS_VERSION = "local-draft-1";
const STATUSES = ["pending", "approved", "rejected", "suspended"];
const ROLES = ["editor", "viewer"];
const KINDS = ["idea", "problem", "solution", "action", "metric"];

const emptyState = () => ({ accounts: [], workspaces: [], boards: [], members: [], notes: [], connections: [] });
const publicAccount = ({ password_hash, password_salt, ...rest }) => rest;
function fail(message) { throw new Error(message); }

function cleanText(value, max, label) {
  const text = String(value ?? "").trim();
  if (!text || text.length > max) fail(`${label}은(는) 1~${max}자로 입력하세요.`);
  return text;
}
function checkNoteFields(f) {
  if (typeof f.content !== "string" || f.content.length > 20000) fail("메모 내용은 20,000자까지 입력할 수 있습니다.");
  if (!KINDS.includes(f.kind)) fail("알 수 없는 메모 분류입니다.");
  if (!/^#[0-9a-f]{6}$/i.test(f.color)) fail("색상 값을 확인하세요.");
  if (!Number.isFinite(f.position_x) || !Number.isFinite(f.position_y)) fail("메모 위치를 확인하세요.");
}

/** @param {{getItem(k:string):string|null,setItem(k:string,v:string):void}} storage */
export function createStore(storage) {
  const id = () => globalThis.crypto.randomUUID();
  const now = () => new Date().toISOString();

  function read() {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    try { return { ...emptyState(), ...JSON.parse(raw) }; }
    // Never overwrite unreadable data with an empty state.
    catch { return fail("저장된 데이터를 읽을 수 없습니다. 브라우저 저장소를 확인하세요."); }
  }
  /** Applies a change and persists it only if the whole change succeeds. */
  function write(change) {
    const state = read();
    const result = change(state);
    try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch { fail("브라우저에 저장하지 못했습니다. 저장 공간을 확인하세요."); }
    return result;
  }

  function active(s, uid) {
    const a = s.accounts.find(x => x.user_id === uid);
    if (!a || a.approval_status !== "approved") fail("승인된 계정이 아닙니다.");
    return a;
  }
  function admin(s, uid) {
    if (!active(s, uid).is_admin) fail("관리자만 할 수 있습니다.");
  }
  function access(s, uid, boardId) {
    active(s, uid);
    const board = s.boards.find(b => b.id === boardId);
    const space = board && s.workspaces.find(w => w.id === board.workspace_id);
    const owner = !!space && space.owner_id === uid;
    const member = s.members.find(m => m.board_id === boardId && m.user_id === uid);
    if (!space || (!owner && !member)) fail("보드 접근 권한이 없습니다.");
    return { board, space, owner, role: member?.role ?? "", editable: owner || member?.role === "editor" };
  }
  function ownerOf(s, uid, boardId) {
    const a = access(s, uid, boardId);
    if (!a.owner) fail("보드 소유자만 할 수 있습니다.");
    return a;
  }
  function editor(s, uid, boardId) {
    if (!access(s, uid, boardId).editable) fail("편집 권한이 없습니다.");
  }

  return {
    /** The first account on this browser becomes the approved administrator. */
    async signup(input) {
      const body = validateSignup(input);
      const salt = newSalt();
      const hash = await hashPassword(body.password, salt);
      return write(s => {
        // Checked inside the write so a concurrent signup cannot reuse the address.
        if (s.accounts.some(a => a.email === body.email)) fail("이미 가입된 이메일입니다.");
        const first = s.accounts.length === 0, at = now();
        const account = {
          user_id: id(), email: body.email, name: body.name, birth_date: body.birth_date, phone: body.phone,
          is_admin: first, approval_status: first ? "approved" : "pending", created_at: at,
          terms_version: TERMS_VERSION, consent_at: at, agree_marketing: body.agree_marketing,
          password_salt: salt, password_hash: hash,
        };
        s.accounts.push(account);
        return { email: account.email, is_admin: first };
      });
    },
    async signIn(email, password) {
      const address = normalizeEmail(email);
      const account = read().accounts.find(a => a.email === address);
      if (!account || await hashPassword(password, account.password_salt) !== account.password_hash) fail("이메일 또는 비밀번호가 올바르지 않습니다.");
      return account.user_id;
    },
    isEmailTaken(email) { const address = normalizeEmail(email); return read().accounts.some(a => a.email === address); },
    hasAccounts() { return read().accounts.length > 0; },
    getAccount(uid) {
      const a = read().accounts.find(x => x.user_id === uid);
      return a ? publicAccount(a) : null;
    },
    listAccounts(uid) {
      const s = read();
      admin(s, uid);
      return s.accounts.map(publicAccount);
    },
    reviewAccount(uid, targetId, status) {
      write(s => {
        admin(s, uid);
        if (uid === targetId) fail("본인 계정의 상태는 바꿀 수 없습니다.");
        if (!STATUSES.includes(status)) fail("알 수 없는 상태입니다.");
        const target = s.accounts.find(a => a.user_id === targetId) ?? fail("회원을 찾을 수 없습니다.");
        target.approval_status = status;
      });
    },

    listSpaces(uid) {
      const s = read();
      active(s, uid);
      const joined = new Set(s.members.filter(m => m.user_id === uid).map(m => s.boards.find(b => b.id === m.board_id)?.workspace_id));
      return s.workspaces.filter(w => w.owner_id === uid || joined.has(w.id));
    },
    listBoards(uid) {
      const s = read();
      active(s, uid);
      return s.boards.filter(b => s.workspaces.some(w => w.id === b.workspace_id && w.owner_id === uid) || s.members.some(m => m.board_id === b.id && m.user_id === uid));
    },
    createSpace(uid, name) {
      return write(s => {
        admin(s, uid);
        const space = { id: id(), owner_id: uid, name: cleanText(name, 120, "작업공간 이름"), created_at: now() };
        s.workspaces.push(space);
        return space;
      });
    },
    createBoard(uid, spaceId, title) {
      return write(s => {
        active(s, uid);
        if (!s.workspaces.some(w => w.id === spaceId && w.owner_id === uid)) fail("작업공간 소유자만 보드를 만들 수 있습니다.");
        const board = { id: id(), workspace_id: spaceId, title: cleanText(title, 160, "보드 이름"), created_at: now() };
        s.boards.push(board);
        return board;
      });
    },

    /** Board participants and the approved accounts that can still be added. */
    listMembers(uid, boardId) {
      const s = read();
      ownerOf(s, uid, boardId);
      const nameOf = userId => s.accounts.find(a => a.user_id === userId)?.name ?? "알 수 없음";
      return {
        members: s.members.filter(m => m.board_id === boardId).map(m => ({ user_id: m.user_id, role: m.role, name: nameOf(m.user_id) })),
        candidates: s.accounts.filter(a => a.approval_status === "approved" && a.user_id !== uid).map(a => ({ user_id: a.user_id, name: a.name, email: a.email })),
      };
    },
    assignMember(uid, boardId, targetId, role) {
      write(s => {
        ownerOf(s, uid, boardId);
        if (!ROLES.includes(role)) fail("알 수 없는 역할입니다.");
        if (targetId === uid) fail("소유자에게는 역할을 배정하지 않습니다.");
        active(s, targetId);
        const existing = s.members.find(m => m.board_id === boardId && m.user_id === targetId);
        if (existing) existing.role = role;
        else s.members.push({ board_id: boardId, user_id: targetId, role });
      });
    },
    revokeMember(uid, boardId, targetId) {
      write(s => {
        ownerOf(s, uid, boardId);
        s.members = s.members.filter(m => !(m.board_id === boardId && m.user_id === targetId));
      });
    },

    loadBoard(uid, boardId) {
      const s = read();
      const { owner, editable } = access(s, uid, boardId);
      const notes = s.notes.filter(n => n.board_id === boardId);
      return { owner, editable, notes: notes.filter(n => !n.deleted_at), edges: visibleEdges(notes, s.connections.filter(c => c.board_id === boardId)) };
    },
    addNote(uid, boardId, fields) {
      return write(s => {
        editor(s, uid, boardId);
        const note = { content: "", kind: "idea", color: "#fff1ad", position_x: 30, position_y: 30, width: 220, height: 180, ...fields, id: id(), board_id: boardId, version: 1, updated_at: now(), deleted_at: null };
        checkNoteFields(note);
        s.notes.push(note);
        return note;
      });
    },
    /** Optimistic concurrency: a save based on an older version is reported, never applied. */
    saveNote(uid, boardId, noteId, baseVersion, patch) {
      return write(s => {
        editor(s, uid, boardId);
        const note = s.notes.find(n => n.id === noteId && n.board_id === boardId) ?? fail("메모를 찾을 수 없습니다.");
        if (note.version !== baseVersion || note.deleted_at) return { status: "conflict", row: { ...note } };
        const next = { ...note };
        for (const key of ["content", "kind", "color", "position_x", "position_y", "deleted_at"]) if (key in patch) next[key] = patch[key];
        checkNoteFields(next);
        Object.assign(note, next, { version: nextVersion(baseVersion), updated_at: now() });
        return { status: "saved", row: { ...note } };
      });
    },
    addConnection(uid, boardId, sourceId, targetId) {
      write(s => {
        editor(s, uid, boardId);
        const alive = noteId => s.notes.some(n => n.id === noteId && n.board_id === boardId && !n.deleted_at);
        if (sourceId === targetId || !alive(sourceId) || !alive(targetId)) fail("연결할 수 없는 메모입니다.");
        if (s.connections.some(c => !c.deleted_at && c.source_note_id === sourceId && c.target_note_id === targetId)) fail("이미 연결되어 있습니다.");
        s.connections.push({ id: id(), board_id: boardId, source_note_id: sourceId, target_note_id: targetId, deleted_at: null });
      });
    },
    removeConnection(uid, boardId, connectionId) {
      write(s => {
        editor(s, uid, boardId);
        const edge = s.connections.find(c => c.id === connectionId && c.board_id === boardId) ?? fail("연결선을 찾을 수 없습니다.");
        edge.deleted_at = now();
      });
    },
  };
}

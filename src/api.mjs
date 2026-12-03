// Supabase data layer. Permissions are enforced by supabase/migrations, not here.
import { normalizeEmail, validateSignup } from "../shared/identity.mjs";
import { nextVersion, visibleEdges } from "./logic.mjs";

const TERMS_VERSION = "draft-2";
const ACCOUNT = "user_id,email,name,birth_date,phone,agree_marketing,is_admin,approval_status,created_at";

export class AccessDenied extends Error {}

/** Turns Supabase errors into messages a member can act on. */
export function errorMessage(error) {
  const code = error?.code ?? "", text = error?.message ?? String(error);
  if (code === "invalid_credentials" || /invalid login credentials/i.test(text)) return "이메일 또는 비밀번호가 올바르지 않습니다.";
  if (code === "user_already_exists" || /already registered/i.test(text)) return "이미 가입된 이메일입니다.";
  if (code === "email_not_confirmed" || /email not confirmed/i.test(text)) return "이메일 인증이 필요합니다. 받은 메일을 확인하세요.";
  if (code === "email_address_invalid" || code === "email_address_not_authorized") return "이 이메일 주소로는 가입할 수 없습니다.";
  if (code === "weak_password") return "더 강한 비밀번호를 사용하세요.";
  if (/rate.?limit/i.test(code + text)) return "요청이 너무 많습니다. 잠시 후 다시 시도하세요.";
  if (/database error saving new user/i.test(text)) return "가입 정보를 저장하지 못했습니다. 입력값을 확인하거나 운영자에게 문의하세요.";
  if (code === "PGRST205" || code === "42P01") return "데이터베이스가 아직 준비되지 않았습니다. 운영자에게 문의하세요.";
  if (code === "42501") return "권한이 없습니다.";
  if (code === "23505") return "이미 등록되어 있습니다.";
  if (code === "23514") return "입력할 수 없는 값입니다.";
  if (/failed to fetch|networkerror|load failed/i.test(text)) return "서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.";
  return text;
}

function check({ data, error }) {
  if (error) throw new Error(errorMessage(error));
  return data;
}
/** For writes that must touch a row: row level security silently filters the others. */
function required(result) {
  const data = check(result);
  if (!data || (Array.isArray(data) && !data.length)) throw new AccessDenied("권한이 없거나 대상을 찾을 수 없습니다.");
  return data;
}

/** @param {import("@supabase/supabase-js").SupabaseClient} client */
export function createApi(client) {
  const from = table => client.from(table);
  return {
    /** `signedIn` is false when the project still requires email confirmation. */
    async signup(input) {
      const body = validateSignup(input);
      const data = check(await client.auth.signUp({
        email: body.email, password: body.password,
        options: { data: { name: body.name, birth_date: body.birth_date, phone: body.phone, agree_terms: true, agree_privacy: true, agree_marketing: body.agree_marketing, terms_version: TERMS_VERSION } },
      }));
      return { email: body.email, signedIn: !!data.session };
    },
    async signIn(email, password) { check(await client.auth.signInWithPassword({ email: normalizeEmail(email), password })); },
    async signOut() { check(await client.auth.signOut({ scope: "local" })); },
    /** @param {(userId: string | null) => void} listener */
    onSession(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => listener(session?.user.id ?? null));
      return () => data.subscription.unsubscribe();
    },

    async getAccount(uid) { return check(await from("accounts").select(ACCOUNT).eq("user_id", uid).maybeSingle()); },
    async listAccounts() { return check(await from("accounts").select(ACCOUNT).order("created_at")); },
    async reviewAccount(targetId, status) { required(await from("accounts").update({ approval_status: status }).eq("user_id", targetId).select("user_id")); },

    async listSpaces() { return check(await from("workspaces").select("id,owner_id,name").order("created_at")); },
    async listBoards() { return check(await from("boards").select("id,workspace_id,title").order("created_at")); },
    async createSpace(name) { return check(await from("workspaces").insert({ name: name.trim() }).select("id,owner_id,name").single()); },
    async createBoard(spaceId, title) { return check(await from("boards").insert({ workspace_id: spaceId, title: title.trim() }).select("id,workspace_id,title").single()); },

    /** Only administrators own boards, so the owner can read the account list. */
    async listMembers(uid, boardId) {
      const [members, accounts] = await Promise.all([
        from("board_members").select("user_id,role").eq("board_id", boardId).then(check),
        from("accounts").select("user_id,name,email,approval_status").order("name").then(check),
      ]);
      return {
        members: members.map(m => ({ ...m, name: accounts.find(a => a.user_id === m.user_id)?.name ?? "알 수 없음" })),
        candidates: accounts.filter(a => a.approval_status === "approved" && a.user_id !== uid),
      };
    },
    async assignMember(boardId, userId, role) { required(await from("board_members").upsert({ board_id: boardId, user_id: userId, role }, { onConflict: "board_id,user_id" }).select("user_id")); },
    async revokeMember(boardId, userId) { required(await from("board_members").delete().eq("board_id", boardId).eq("user_id", userId).select("user_id")); },

    async loadBoard(uid, boardId) {
      const [board, member, notes, connections] = await Promise.all([
        from("boards").select("id,workspaces(owner_id)").eq("id", boardId).maybeSingle().then(check),
        from("board_members").select("role").eq("board_id", boardId).eq("user_id", uid).maybeSingle().then(check),
        from("notes").select("*").eq("board_id", boardId).order("created_at").then(check),
        from("connections").select("id,source_note_id,target_note_id,deleted_at").eq("board_id", boardId).then(check),
      ]);
      if (!board) throw new AccessDenied("보드 접근 권한이 없습니다.");
      const owner = board.workspaces?.owner_id === uid;
      return { owner, editable: owner || member?.role === "editor", notes: notes.filter(n => !n.deleted_at), edges: visibleEdges(notes, connections) };
    },
    async addNote(boardId, fields) { return check(await from("notes").insert({ ...fields, board_id: boardId }).select("*").single()); },
    /** Optimistic concurrency: a save based on an older version is reported, never applied. */
    async saveNote(boardId, noteId, baseVersion, patch) {
      const { data, error } = await from("notes").update({ ...patch, version: nextVersion(baseVersion) })
        .eq("board_id", boardId).eq("id", noteId).eq("version", baseVersion).select("*").maybeSingle();
      // 40001 is the database's version check; it is handled as a conflict below.
      if (error && error.code !== "40001") throw new Error(errorMessage(error));
      if (data) return { status: "saved", row: data };
      const latest = check(await from("notes").select("*").eq("board_id", boardId).eq("id", noteId).maybeSingle());
      if (!latest || latest.version === baseVersion) throw new AccessDenied("편집 권한이 없습니다.");
      return { status: "conflict", row: latest };
    },
    async addConnection(boardId, sourceId, targetId) {
      const { error } = await from("connections").insert({ board_id: boardId, source_note_id: sourceId, target_note_id: targetId });
      if (error) throw new Error(error.code === "23505" ? "이미 연결되어 있습니다." : errorMessage(error));
    },
    async removeConnection(boardId, connectionId) { required(await from("connections").update({ deleted_at: new Date().toISOString() }).eq("board_id", boardId).eq("id", connectionId).select("id")); },

    /** Calls `listener` on database changes, on window focus and every 15 seconds as a fallback. */
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) start();
      return () => { listeners.delete(listener); if (!listeners.size) stop(); };
    },
  };
}

const listeners = new Set();
let stop = () => {}, start = () => {};
/** Wires the shared change feed to a client. Called once by the app. */
export function connectLiveUpdates(client) {
  start = () => {
    let pending;
    const notify = () => { clearTimeout(pending); pending = setTimeout(() => listeners.forEach(l => l()), 150); };
    const channel = client.channel("whiteboard").on("postgres_changes", { event: "*", schema: "public" }, notify).subscribe();
    const timer = setInterval(notify, 15000);
    window.addEventListener("focus", notify);
    stop = () => { clearTimeout(pending); clearInterval(timer); window.removeEventListener("focus", notify); void client.removeChannel(channel); };
  };
}

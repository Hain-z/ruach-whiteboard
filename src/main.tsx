import {useState,useEffect,useRef,useCallback} from "react";
import type {FormEvent,PointerEvent as PE} from "react";
import {createRoot} from "react-dom/client";
import {createClient} from "@supabase/supabase-js";
import type {Session} from "@supabase/supabase-js";
import {authAddress,validateSignup} from "../shared/identity.mjs";
import {nextVersion,classifySave,visibleEdges,clampPosition} from "./logic.mjs";
import "./style.css";

const url=import.meta.env.VITE_SUPABASE_URL?.trim();
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const db=url==="https://xrilonxrcsxnrfvmhfdx.supabase.co"&&key?.startsWith("sb_publishable_")&&key!=="sb_publishable_REPLACE_ME"?createClient(url,key):null;
const err=(e:unknown)=>e instanceof Error?e.message:typeof e==="object"&&e!==null&&"message" in e?String(e.message):String(e);
function ok<T extends {error:unknown}>(r:T):T{if(r.error)throw r.error;return r;}
type Account={user_id:string;name:string;login_id:string;approval_status:string;birth_date:string;phone_last4:string;created_at:string};
type Space={id:string;owner_id:string;name:string;archived_at:string|null};
type Board={id:string;workspace_id:string;title:string;archived_at:string|null};
type Note={id:string;board_id:string;content:string;kind:string;color:string;position_x:number;position_y:number;width:number;height:number;version:number;deleted_at:string|null};
type Edge={id:string;source_note_id:string;target_note_id:string;deleted_at:string|null};
type Patch=Pick<Note,"content"|"kind"|"color"|"position_x"|"position_y">;
type SaveResult={status:string;row?:Note;error?:string};
const kinds:Record<string,string>={idea:"아이디어",problem:"문제",solution:"해결",action:"실행",metric:"지표"};
const colors=["#fff1ad","#dbeafe","#d8f1df","#ffdce0","#e9d5ff","#ffffff"];
const draftOf=(n:Note):Patch=>({content:n.content,kind:n.kind,color:n.color,position_x:n.position_x,position_y:n.position_y});
const dirty=(a:Patch,b:Note)=>JSON.stringify(a)!==JSON.stringify(draftOf(b));
function allowLeave(){return !document.querySelector("[data-unsaved=true]")||window.confirm("저장되지 않은 변경이 있습니다. 화면을 이동할까요?");}
function Auth(){
 const [signup,setSignup]=useState(false),[login,setLogin]=useState(""),[name,setName]=useState(""),[birth,setBirth]=useState(""),[last,setLast]=useState(""),[pw,setPw]=useState(""),[confirm,setConfirm]=useState(""),[consent,setConsent]=useState(false),[issued,setIssued]=useState(""),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setMsg("");try{
  if(signup){const body={name,birth_date:birth,phone_last4:last,password:pw,password_confirm:confirm,consent};validateSignup(body);
   const r=await fetch("/api/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const data=await r.json();if(!r.ok)throw Error(data.error||"가입 실패");setIssued(data.login_id);setLogin(data.login_id);setSignup(false);setMsg("가입 신청 완료. ID를 별도로 보관하세요. 승인 전에는 보드에 접근할 수 없습니다.");
  }else{ok(await db!.auth.signInWithPassword({email:authAddress(login.trim().toLowerCase()),password:pw}));}
 }catch(e){setMsg(err(e));}finally{setPw("");setConfirm("");setBusy(false);}}
 return <main className="auth"><div className="brand">RUACH <small>WHITEBOARD</small></div><h1>{signup?"회원가입":"로그인"}</h1><p>내부 협업 공간 · 승인된 회원만 사용</p>{issued&&<div className="notice"><b>발급된 로그인 ID</b><code>{issued}</code><button onClick={()=>navigator.clipboard.writeText(issued).then(()=>setMsg("ID 복사 완료")).catch(()=>setMsg("ID를 직접 복사하세요."))}>복사</button><p>이메일 복구 기능은 아직 없습니다. ID를 안전하게 보관하세요.</p></div>}<form onSubmit={submit}>{signup?<><label>이름<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label><label>생년월일<input type="date" required min="1900-01-01" max={new Date().toISOString().slice(0,10)} value={birth} onChange={e=>setBirth(e.target.value)}/></label><label>휴대전화 뒤 4자리<input inputMode="numeric" pattern="[0-9]{4}" required maxLength={4} value={last} onChange={e=>setLast(e.target.value)} placeholder="0123"/></label></>:<label>로그인 ID<input required value={login} onChange={e=>setLogin(e.target.value)} autoComplete="username"/></label>}<label>비밀번호<input required type="password" minLength={8} value={pw} onChange={e=>setPw(e.target.value)} autoComplete={signup?"new-password":"current-password"}/></label>{signup&&<><label>비밀번호 확인<input required type="password" minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password"/></label><details><summary>개인정보 처리 안내 (로컬 테스트용 초안)</summary><p>이름·생년월일·전화번호 뒤 4자리를 가입 심사와 계정 구분에 사용합니다. 비밀번호는 인증 시스템이 관리합니다. 운영자에게 정정 및 삭제를 요청할 수 있습니다. 실제 베타 모집 전에 운영자 연락처·보유 기간·동의 문구를 확정해야 합니다.</p></details><label className="check"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>테스트용 개인정보 처리 안내에 동의합니다.</label></>}<button className="primary" disabled={busy}>{busy?"처리 중…":signup?"가입 신청":"로그인"}</button></form><button className="link" onClick={()=>{setSignup(!signup);setMsg("");setPw("");setConfirm("");}}>{signup?"로그인으로":"회원가입"}</button><p role="status">{msg}</p></main>;
}
function App(){
 const [session,setSession]=useState<Session|null>(null),[ready,setReady]=useState(false);
 useEffect(()=>{if(!db)return;let live=true;const {data}=db.auth.onAuthStateChange((_e,s)=>{if(live){setSession(s);setReady(true);}});db.auth.getSession().then(r=>{if(live){setSession(r.data.session);setReady(true);}}).catch(()=>{if(live)setReady(true);});return()=>{live=false;data.subscription.unsubscribe();};},[]);
 if(!db)return <main className="auth"><h1>환경 설정 필요</h1><p>.env.local의 Whiteboard URL과 Publishable Key를 확인하고 다시 실행하세요. Secret Key는 VITE_ 접두사를 사용하지 마세요.</p></main>;
 if(!ready)return <main className="auth">인증 확인 중…</main>;
 return session?<AccountGate key={session.user.id} uid={session.user.id}/>:<Auth/>;
}
function AccountGate({uid}:{uid:string}){
 const [account,setAccount]=useState<Account|null>(null),[ready,setReady]=useState(false),[msg,setMsg]=useState("");
 const load=useCallback(async()=>{try{const r=ok(await db!.from("beta_accounts").select("user_id,name,login_id,approval_status,birth_date,phone_last4,created_at").eq("user_id",uid).maybeSingle());setAccount(r.data as Account|null);setMsg("");}catch(e){setAccount(null);setMsg(err(e));}finally{setReady(true);}},[uid]);
 useEffect(()=>{void load();const timer=window.setInterval(load,15000);return()=>clearInterval(timer);},[load]);
 async function logout(){if(allowLeave()){const r=await db!.auth.signOut();if(r.error)setMsg(r.error.message);}}
 if(!ready)return <main className="auth">계정 상태 확인 중…</main>;
 if(!account||account.approval_status!=="approved")return <main className="auth"><h1>계정 상태</h1><p>{account?({pending:"관리자 승인 대기",rejected:"가입 거절",suspended:"계정 정지"} as Record<string,string>)[account.approval_status]:"회원 정보 없음"}</p><p>{account?.name}</p><code>{account?.login_id}</code><p role="status">{msg}</p><button onClick={load}>승인 상태 새로고침</button> <button onClick={logout}>로그아웃</button></main>;
 return <Workspace account={account} logout={logout}/>;
}
function Workspace({account,logout}:{account:Account;logout:()=>Promise<void>}){
 const uid=account.user_id;
 const [spaces,setSpaces]=useState<Space[]>([]),[boards,setBoards]=useState<Board[]>([]),[sid,setSid]=useState(""),[bid,setBid]=useState(""),[name,setName]=useState(""),[title,setTitle]=useState(""),[admin,setAdmin]=useState(false),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const space=spaces.find(s=>s.id===sid),board=boards.find(b=>b.id===bid&&b.workspace_id===sid),owner=space?.owner_id===uid;
 const refresh=useCallback(async()=>{try{const [s,b]=await Promise.all([db!.from("workspaces").select("*").is("archived_at",null).order("created_at"),db!.from("boards").select("*").is("archived_at",null).order("created_at")]);ok(s);ok(b);setSpaces(s.data as Space[]);setBoards(b.data as Board[]);}catch(e){setSpaces([]);setBoards([]);setMsg(err(e));}},[]);
 useEffect(()=>{void refresh();const timer=window.setInterval(refresh,15000);return()=>clearInterval(timer);},[refresh]);
 useEffect(()=>{const fn=(e:BeforeUnloadEvent)=>{if(document.querySelector("[data-unsaved=true]")){e.preventDefault();e.returnValue="";}};window.addEventListener("beforeunload",fn);return()=>window.removeEventListener("beforeunload",fn);},[]);
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setMsg("");try{await fn();}catch(e){setMsg(err(e));}finally{setBusy(false);}}
 async function createSpace(e:FormEvent){e.preventDefault();await run(async()=>{const r=ok(await db!.from("workspaces").insert({name:name.trim()}).select("id").single());if(!r.data?.id)throw Error("워크스페이스 생성 결과를 확인할 수 없습니다. 목록을 새로고침하세요.");const id=r.data.id;setName("");await refresh();setSid(id);setBid("");});}
 async function createBoard(e:FormEvent){e.preventDefault();await run(async()=>{const r=ok(await db!.from("boards").insert({workspace_id:sid,title:title.trim()}).select("id").single());if(!r.data?.id)throw Error("화이트보드 생성 결과를 확인할 수 없습니다. 목록을 새로고침하세요.");const id=r.data.id;setTitle("");await refresh();setBid(id);});}
 return <div className="shell"><header><div className="brand">RUACH <small>WHITEBOARD</small></div><div>{account.name} <button onClick={logout}>로그아웃</button></div></header><aside><h2>내 계정</h2><code className="wrap">{account.login_id}</code><details><summary>참여자 UUID</summary><code className="wrap">{uid}</code></details><button onClick={()=>{if(allowLeave())setAdmin(!admin);}}>{admin?"보드로 돌아가기":"회원 승인 관리"}</button><small>관리자 전용 · 일반 회원은 본인 행만 표시</small><h2>워크스페이스</h2>{spaces.map(s=><button key={s.id} className={"nav "+(sid===s.id?"selected":"")} onClick={()=>{if(allowLeave()){setSid(s.id);setBid("");setAdmin(false);}}}>{s.name}{s.owner_id===uid?" · 소유자":""}</button>)}<form onSubmit={createSpace}><input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="새 작업공간"/><button disabled={busy}>생성</button></form><small>생성은 등록된 관리자만 가능합니다.</small><h2>화이트보드</h2>{boards.filter(b=>b.workspace_id===sid).map(b=><button key={b.id} className={"nav "+(bid===b.id?"selected":"")} onClick={()=>{if(allowLeave()){setBid(b.id);setAdmin(false);}}}>{b.title}</button>)}{owner&&<form onSubmit={createBoard}><input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="새 보드 이름"/><button disabled={busy}>생성</button></form>}<button onClick={refresh}>목록 새로고침</button><p role="status">{msg}</p></aside><main className="workspace">{admin?<Review uid={uid}/>:space&&board?<BoardView key={board.id+uid} board={board} space={space} uid={uid}/>:<div className="empty"><h1>생각을 연결하는 공간</h1><p>왼쪽에서 작업공간과 보드를 선택하세요. 승인된 회원도 보드 역할 배정이 필요합니다.</p></div>}</main></div>;
}
function Review({uid}:{uid:string}){
 const [rows,setRows]=useState<Account[]>([]),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{const r=ok(await db!.from("beta_accounts").select("user_id,name,login_id,approval_status,birth_date,phone_last4,created_at").order("created_at"));setRows(r.data as Account[]);}catch(e){setRows([]);setMsg(err(e));}},[]);
 useEffect(()=>{void load();},[load]);
 async function review(id:string,status:string){if(busy||id===uid)return;setBusy(true);try{ok(await db!.from("beta_accounts").update({approval_status:status}).eq("user_id",id).select("user_id").single());setMsg("처리 완료");await load();}catch(e){setMsg(err(e));}finally{setBusy(false);}}
 return <section className="panel"><h1>회원 승인 관리</h1><p>RLS에서 권한을 검사합니다. 일반 회원은 본인 정보만 볼 수 있고 본인 승인은 불가능합니다.</p><button onClick={load}>새로고침</button>{rows.map(a=><div className="member" key={a.user_id}><div><b>{a.name}</b> · {a.approval_status}<code className="wrap">{a.login_id}</code><code className="wrap">{a.user_id}</code><details><summary>식별 정보 (필요 시 확인)</summary>{a.birth_date} · {a.phone_last4}</details></div>{a.user_id!==uid&&<div>{(["approved","rejected","suspended"] as const).map(s=><button key={s} disabled={busy} onClick={()=>review(a.user_id,s)}>{{approved:"승인",rejected:"거절",suspended:"정지"}[s]}</button>)}</div>}</div>)}<p role="status">{msg}</p></section>;
}
function Members({board,space}:{board:Board;space:Space}){
 const [uid,setUid]=useState(""),[role,setRole]=useState("editor"),[list,setList]=useState<{user_id:string;role:string}[]>([]),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{const r=ok(await db!.from("board_members").select("user_id,role").eq("board_id",board.id));setList(r.data as {user_id:string;role:string}[]);},[board.id]);
 useEffect(()=>{load().catch(e=>setMsg(err(e)));},[load]);
 async function assign(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);try{
 const id=uid.trim();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error("UUID 형식을 확인하세요.");
 const a=ok(await db!.from("beta_accounts").select("approval_status").eq("user_id",id).maybeSingle());if(a.data?.approval_status!=="approved")throw Error("먼저 회원 계정 승인이 필요합니다.");
 const m=ok(await db!.from("workspace_members").select("status").eq("workspace_id",space.id).eq("user_id",id).maybeSingle());
 if(m.data)ok(await db!.from("workspace_members").update({status:"active"}).eq("workspace_id",space.id).eq("user_id",id).select("user_id").single());else ok(await db!.from("workspace_members").insert({workspace_id:space.id,user_id:id,status:"active"}));
 const b=ok(await db!.from("board_members").select("role").eq("board_id",board.id).eq("user_id",id).maybeSingle());
 if(b.data)ok(await db!.from("board_members").update({role}).eq("board_id",board.id).eq("user_id",id).select("user_id").single());else ok(await db!.from("board_members").insert({board_id:board.id,workspace_id:space.id,user_id:id,role}));
 setUid("");setMsg("역할 배정 완료");await load();
 }catch(e){setMsg(err(e)+" · 두 단계 중 일부만 저장됐을 수 있습니다. 목록 확인 후 재시도하세요.");}finally{setBusy(false);}}
 async function revoke(id:string){if(busy)return;setBusy(true);try{ok(await db!.from("board_members").delete().eq("board_id",board.id).eq("user_id",id).select("user_id").single());await load();setMsg("보드 접근 해제 완료");}catch(e){setMsg(err(e));}finally{setBusy(false);}}
 return <section className="members"><h3>보드 참여자</h3><form onSubmit={assign}><input required value={uid} onChange={e=>setUid(e.target.value)} placeholder="승인된 회원 UUID"/><select value={role} onChange={e=>setRole(e.target.value)}><option value="editor">편집자</option><option value="viewer">열람자</option></select><button disabled={busy}>배정</button></form>{list.map(m=><div key={m.user_id}><code>{m.user_id}</code> · {m.role} <button disabled={busy} onClick={()=>revoke(m.user_id)}>해제</button></div>)}<p role="status">{msg}</p></section>;
}
function BoardView({board,space,uid}:{board:Board;space:Space;uid:string}){
 const [notes,setNotes]=useState<Note[]>([]),[edges,setEdges]=useState<Edge[]>([]),[allowed,setAllowed]=useState(false),[role,setRole]=useState(""),[ready,setReady]=useState(false),[msg,setMsg]=useState(""),[source,setSource]=useState(""),[members,setMembers]=useState(false),[busy,setBusy]=useState(false);
 const owner=space.owner_id===uid,editable=allowed&&(owner||role==="editor");
 const alive=useRef(true),seq=useRef(0);
 const load=useCallback(async()=>{const n=++seq.current;try{const b=ok(await db!.from("boards").select("id").eq("id",board.id).is("archived_at",null).maybeSingle());if(!b.data)throw Error("보드 접근 권한 없음");
 const [a,c,r]=await Promise.all([db!.from("notes").select("*").eq("board_id",board.id),db!.from("connections").select("*").eq("board_id",board.id),db!.from("board_members").select("role").eq("board_id",board.id).eq("user_id",uid).maybeSingle()]);ok(a);ok(c);ok(r);if(!alive.current||n!==seq.current)return;setNotes(a.data as Note[]);setEdges(c.data as Edge[]);setRole(r.data?.role||"");setAllowed(true);setReady(true);
 }catch(e){if(alive.current&&n===seq.current){setAllowed(false);setNotes([]);setEdges([]);setReady(true);setMsg(err(e));}}},[board.id,uid]);
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;++seq.current;};},[load]);
 function replace(row:Note){++seq.current;setNotes(old=>old.map(n=>n.id===row.id?row:n));}
 async function save(base:Note,patch:Partial<Patch>&{deleted_at?:string}):Promise<SaveResult>{if(!editable)return{status:"error",error:"편집 권한 없음"};try{const r=await db!.from("notes").update({...patch,version:nextVersion(base.version)}).eq("board_id",board.id).eq("id",base.id).eq("version",base.version).select("*").maybeSingle();const status=classifySave(r.error,r.data);if(status==="saved"&&r.data){const row=r.data as Note;replace(row);return{status,row};}if(status==="conflict"){const l=await db!.from("notes").select("*").eq("board_id",board.id).eq("id",base.id).maybeSingle();return{status,row:l.data as Note|undefined,error:l.error?.message||(!l.data?"최신 데이터 접근 불가":undefined)};}return{status,error:err(r.error)};}catch(e){return{status:"error",error:err(e)};}}
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setMsg("");try{await fn();}catch(e){setMsg(err(e));}finally{setBusy(false);}}
 const live=notes.filter(n=>!n.deleted_at),visible=visibleEdges(notes,edges) as Edge[];
 async function add(){await run(async()=>{const r=ok(await db!.from("notes").insert({board_id:board.id,content:"",position_x:30+(live.length%7)*250,position_y:30+(Math.floor(live.length/7)%6)*210,color:colors[0],width:220,height:180}).select("*").single());++seq.current;setNotes(old=>[...old,r.data as Note]);});}
 async function connect(id:string){if(!source){setSource(id);setMsg("연결할 대상 메모를 선택하세요.");return;}if(source===id){setSource("");return;}await run(async()=>{const r=ok(await db!.from("connections").insert({board_id:board.id,source_note_id:source,target_note_id:id}).select("*").single());setEdges(old=>[...old,r.data as Edge]);setSource("");});}
 async function removeEdge(id:string){await run(async()=>{ok(await db!.from("connections").update({deleted_at:new Date().toISOString()}).eq("board_id",board.id).eq("id",id).select("id").single());setEdges(old=>old.filter(x=>x.id!==id));});}
 return <><div className="boardbar"><div><h1>{board.title}</h1><small>{!ready?"로딩":!allowed?"접근 제한":editable?"편집 가능":"읽기 전용"}</small></div><div className="tools">{editable&&<button className="primary" disabled={busy} onClick={add}>＋ 포스트잇</button>}<button disabled={busy} onClick={()=>run(load)}>새로고침</button>{owner&&allowed&&<button onClick={()=>setMembers(!members)}>참여자 관리</button>}{source&&<button onClick={()=>setSource("")}>연결 취소</button>}</div></div><p className="status" role="status">{msg||"변경 후 0.7초 자동 저장 · 실시간 동기화는 다음 단계"}</p>{owner&&allowed&&members&&<Members board={board} space={space}/>}
 {allowed&&<><div className="canvas-scroll"><div className="canvas"><svg className="edges" width="2400" height="1500"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#64748b"/></marker></defs>{visible.map(e=>{const a=live.find(n=>n.id===e.source_note_id)!,b=live.find(n=>n.id===e.target_note_id)!;return <line key={e.id} x1={a.position_x+a.width/2} y1={a.position_y+a.height/2} x2={b.position_x+b.width/2} y2={b.position_y+b.height/2} stroke="#64748b" strokeWidth="2" markerEnd="url(#arrow)"/>;})}</svg>{live.map(n=><NoteCard key={n.id} note={n} editable={editable} selected={source===n.id} save={save} connect={()=>connect(n.id)}/>)}</div></div><details className="edge-list"><summary>연결선 관리 ({visible.length})</summary>{visible.map(e=><div key={e.id}>{live.find(n=>n.id===e.source_note_id)?.content.slice(0,25)||"빈 메모"} → {live.find(n=>n.id===e.target_note_id)?.content.slice(0,25)||"빈 메모"} {editable&&<button onClick={()=>removeEdge(e.id)}>삭제</button>}</div>)}</details></>}
 </>;
}
function NoteCard({note,editable,selected,save,connect}:{note:Note;editable:boolean;selected:boolean;save:(base:Note,patch:Partial<Patch>&{deleted_at?:string})=>Promise<SaveResult>;connect:()=>void}){
 const [base,setBase]=useState(note),[draft,setDraft]=useState<Patch>(()=>draftOf(note)),[pending,setPending]=useState(false),[failure,setFailure]=useState(""),[conflict,setConflict]=useState<Note|null>(null),[dragging,setDragging]=useState(false);
 const lock=useRef(false),drag=useRef<{x:number;y:number;px:number;py:number}|null>(null),alive=useRef(true);
 const unsaved=dirty(draft,base);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(note.version>base.version&&!pending&&!lock.current){if(unsaved){setConflict(note);setFailure("최신 버전과 충돌");}else{setBase(note);setDraft(draftOf(note));}}},[note,base,pending,unsaved]);
 async function commit(remove=false){if(!editable||lock.current||conflict||dragging)return;lock.current=true;setPending(true);setFailure("");const r=await save(base,remove?{...draft,deleted_at:new Date().toISOString()}:draft);lock.current=false;if(!alive.current)return;setPending(false);if(r.status==="saved"&&r.row){setBase(r.row);setDraft(draftOf(r.row));}else if(r.status==="conflict"){setConflict(r.row||null);setFailure(r.error||"버전 충돌: 내 초안 유지");}else setFailure(r.error||"저장 실패");}
 useEffect(()=>{if(!editable||!unsaved||pending||failure||conflict||dragging)return;const timer=window.setTimeout(()=>{void commit();},700);return()=>clearTimeout(timer);},[draft,base,pending,failure,conflict,dragging,editable,unsaved]);
 function change(p:Partial<Patch>){setDraft(d=>({...d,...p}));if(!conflict)setFailure("");}
 function start(e:PE<HTMLDivElement>){if(!editable||pending||conflict||lock.current||e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,px:draft.position_x,py:draft.position_y};setDragging(true);}
 function move(e:PE<HTMLDivElement>){const d=drag.current;if(d)change({position_x:clampPosition(d.px+e.clientX-d.x,2400-note.width),position_y:clampPosition(d.py+e.clientY-d.y,1500-note.height)});}
 function end(e:PE<HTMLDivElement>){if(drag.current)move(e);drag.current=null;setDragging(false);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}
 function resolve(keep:boolean){if(!conflict||conflict.deleted_at)return;setBase(conflict);if(!keep)setDraft(draftOf(conflict));setConflict(null);setFailure("");}
 return <article data-unsaved={unsaved||pending||!!conflict} className={"note "+(selected?"chosen":"")} style={{left:draft.position_x,top:draft.position_y,width:Math.max(note.width,220),minHeight:note.height,backgroundColor:draft.color}}><div className="drag" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{drag.current=null;setDragging(false);}}>{kinds[draft.kind]} · v{base.version} {editable?"⋮⋮":""}</div><textarea aria-label="메모 내용" value={draft.content} readOnly={!editable||pending} maxLength={20000} onChange={e=>change({content:e.target.value})}/>{editable&&<div className="note-tools"><select aria-label="분류" disabled={pending} value={draft.kind} onChange={e=>change({kind:e.target.value})}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select aria-label="색상" disabled={pending} value={draft.color} onChange={e=>change({color:e.target.value})}>{colors.map((c,i)=><option key={c} value={c}>{["노랑","파랑","초록","분홍","보라","흰색"][i]}</option>)}</select><button disabled={pending||!!conflict} onClick={connect}>연결</button><button disabled={pending||!!conflict} onClick={()=>{if(window.confirm("메모를 삭제할까요?"))void commit(true);}}>삭제</button></div>}<small role="status">{pending?"저장 중…":failure|| (unsaved?"저장 대기":"저장됨")}</small>{conflict&&<div className="conflict"><p>서버 최신 내용: {conflict.deleted_at?"삭제된 메모":conflict.content.slice(0,120)}</p>{!conflict.deleted_at&&<><button onClick={()=>resolve(false)}>최신 내용 사용</button><button onClick={()=>resolve(true)}>내 초안 재저장</button></>}</div>}{failure&&!conflict&&editable&&<button onClick={()=>void commit()}>다시 저장</button>}{(failure||conflict)&&<button onClick={()=>navigator.clipboard.writeText(draft.content).catch(()=>{})}>초안 복사</button>}</article>;
}
createRoot(document.getElementById("root")!).render(<App/>);

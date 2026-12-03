import {useCallback,useEffect,useState} from "react";
import type {FormEvent} from "react";
import {allowLeave,db,errorText,useLive} from "../data";
import type {Account} from "../data";
import {AdminBadge} from "./AdminBadge";
import {BoardView} from "./BoardView";
import {Review} from "./Review";

export function Workspace({account,logout}:{account:Account;logout:()=>void}){
 const uid=account.user_id;
 const {data,error,reload}=useLive(useCallback(async()=>{const [spaces,boards]=await Promise.all([db.listSpaces(),db.listBoards()]);return {spaces,boards};},[]));
 const [sid,setSid]=useState(""),[bid,setBid]=useState(""),[name,setName]=useState(""),[title,setTitle]=useState(""),[review,setReview]=useState(false),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const spaces=data?.spaces??[],boards=data?.boards??[];
 const space=spaces.find(s=>s.id===sid),board=boards.find(b=>b.id===bid&&b.workspace_id===sid),owner=space?.owner_id===uid;
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(document.querySelector("[data-unsaved=true]")){e.preventDefault();e.returnValue="";}};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[]);
 async function create(e:FormEvent,action:()=>Promise<void>){e.preventDefault();if(busy||!allowLeave())return;setBusy(true);setMsg("");try{await action();await reload();}catch(e){setMsg(errorText(e));}finally{setBusy(false);}}
 const createSpace=(e:FormEvent)=>create(e,async()=>{const s=await db.createSpace(name);setName("");setSid(s.id);setBid("");setReview(false);});
 const createBoard=(e:FormEvent)=>create(e,async()=>{const b=await db.createBoard(sid,title);setTitle("");setBid(b.id);setReview(false);});
 return <div className="shell">
  <header><div className="brand">RUACH <small>WHITEBOARD</small></div><div>{account.is_admin&&<AdminBadge/>}{account.name} <button onClick={logout}>로그아웃</button></div></header>
  <aside>
   <h2>내 계정</h2><p className="me">{account.is_admin&&<AdminBadge/>}{account.name}</p>
   {account.is_admin&&<button onClick={()=>{if(allowLeave())setReview(!review);}}>{review?"보드로 돌아가기":"회원 승인 관리"}</button>}
   <h2>워크스페이스</h2>
   {spaces.map(s=><button key={s.id} className={"nav "+(sid===s.id?"selected":"")} onClick={()=>{if(allowLeave()){setSid(s.id);setBid("");setReview(false);}}}>{s.name}{s.owner_id===uid?" · 소유자":""}</button>)}
   {account.is_admin?<form onSubmit={createSpace}><input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="새 작업공간"/><button disabled={busy}>생성</button></form>:<small>작업공간은 관리자만 만들 수 있습니다.</small>}
   <h2>화이트보드</h2>
   {boards.filter(b=>b.workspace_id===sid).map(b=><button key={b.id} className={"nav "+(bid===b.id?"selected":"")} onClick={()=>{if(allowLeave()){setBid(b.id);setReview(false);}}}>{b.title}</button>)}
   {owner?<form onSubmit={createBoard}><input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="새 보드 이름"/><button disabled={busy}>생성</button></form>:!space&&<small>작업공간을 먼저 선택하세요.</small>}
   <p role="status">{msg||error}</p>
  </aside>
  <main className="workspace">{review&&account.is_admin?<Review uid={uid}/>:space&&board?<BoardView key={board.id} board={board} uid={uid}/>:<div className="empty"><h1>생각을 연결하는 공간</h1><p>왼쪽에서 작업공간과 보드를 만들거나 선택하세요. 승인된 회원도 보드 역할 배정이 필요합니다.</p></div>}</main>
 </div>;
}

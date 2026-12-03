import {useCallback,useState} from "react";
import type {FormEvent} from "react";
import {db,errorText,useLive} from "../data";
import type {Role} from "../data";

const roleText:Record<Role,string>={editor:"편집자",viewer:"열람자"};

export function Members({boardId,uid}:{boardId:string;uid:string}){
 const {data,error,reload}=useLive(useCallback(()=>db.listMembers(uid,boardId),[uid,boardId]));
 const [target,setTarget]=useState(""),[role,setRole]=useState<Role>("editor"),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 async function run(action:()=>Promise<void>,done:string){if(busy)return;setBusy(true);setMsg("");try{await action();await reload();setMsg(done);}catch(e){setMsg(errorText(e));}finally{setBusy(false);}}
 function assign(e:FormEvent){e.preventDefault();void run(async()=>{await db.assignMember(boardId,target,role);setTarget("");},"역할 배정 완료");}
 return <section className="members">
  <h3>보드 참여자</h3>
  <form onSubmit={assign}>
   <select required aria-label="회원" value={target} onChange={e=>setTarget(e.target.value)}><option value="">승인된 회원 선택</option>{data?.candidates.map(c=><option key={c.user_id} value={c.user_id}>{c.name} ({c.email})</option>)}</select>
   <select aria-label="역할" value={role} onChange={e=>setRole(e.target.value as Role)}><option value="editor">편집자</option><option value="viewer">열람자</option></select>
   <button disabled={busy}>배정</button>
  </form>
  {data?.members.map(m=><div key={m.user_id}>{m.name} · {roleText[m.role]} <button disabled={busy} onClick={()=>void run(()=>db.revokeMember(boardId,m.user_id),"보드 접근 해제 완료")}>해제</button></div>)}
  <p role="status">{msg||error}</p>
 </section>;
}

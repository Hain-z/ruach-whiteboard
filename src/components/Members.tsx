import {useCallback,useState} from "react";
import type {FormEvent} from "react";
import {db,errorText,useSync} from "../data";
import type {MemberData,Role} from "../data";

const roleText:Record<Role,string>={editor:"편집자",viewer:"열람자"};

export function Members({boardId,uid}:{boardId:string;uid:string}){
 const [data,setData]=useState<MemberData>({members:[],candidates:[]}),[target,setTarget]=useState(""),[role,setRole]=useState<Role>("editor"),[msg,setMsg]=useState("");
 const load=useCallback(()=>{try{setData(db.listMembers(uid,boardId));}catch(e){setData({members:[],candidates:[]});setMsg(errorText(e));}},[uid,boardId]);
 useSync(load);
 function run(action:()=>void,done:string){try{action();load();setMsg(done);}catch(e){setMsg(errorText(e));}}
 function assign(e:FormEvent){e.preventDefault();run(()=>{db.assignMember(uid,boardId,target,role);setTarget("");},"역할 배정 완료");}
 return <section className="members">
  <h3>보드 참여자</h3>
  <form onSubmit={assign}>
   <select required aria-label="회원" value={target} onChange={e=>setTarget(e.target.value)}><option value="">승인된 회원 선택</option>{data.candidates.map(c=><option key={c.user_id} value={c.user_id}>{c.name} ({c.login_id.slice(0,9)}…)</option>)}</select>
   <select aria-label="역할" value={role} onChange={e=>setRole(e.target.value as Role)}><option value="editor">편집자</option><option value="viewer">열람자</option></select>
   <button>배정</button>
  </form>
  {data.members.map(m=><div key={m.user_id}>{m.name} · {roleText[m.role]} <button onClick={()=>run(()=>db.revokeMember(uid,boardId,m.user_id),"보드 접근 해제 완료")}>해제</button></div>)}
  <p role="status">{msg}</p>
 </section>;
}

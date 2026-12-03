import {useCallback,useState} from "react";
import {db,errorText,useSync} from "../data";
import type {Account,Status} from "../data";
import {formatPhone} from "../../shared/identity.mjs";

const actions:[Status,string][]=[["approved","승인"],["rejected","거절"],["suspended","정지"]];
const statusText:Record<Status,string>={pending:"승인 대기",approved:"승인",rejected:"거절",suspended:"정지"};

export function Review({uid}:{uid:string}){
 const [rows,setRows]=useState<Account[]>([]),[msg,setMsg]=useState("");
 const load=useCallback(()=>{try{setRows(db.listAccounts(uid));}catch(e){setRows([]);setMsg(errorText(e));}},[uid]);
 useSync(load);
 function review(id:string,status:Status){try{db.reviewAccount(uid,id,status);setMsg("처리 완료");load();}catch(e){setMsg(errorText(e));}}
 return <section className="panel">
  <h1>회원 승인 관리</h1>
  <p>새 탭에서 회원가입하면 여기에 승인 대기로 나타납니다.</p>
  {rows.map(a=><div className="member" key={a.user_id}>
   <div><b>{a.name}</b> · {statusText[a.approval_status]}{a.is_admin&&" · 관리자"}<code className="wrap">{a.email}</code><details><summary>식별 정보 (필요 시 확인)</summary>{a.birth_date} · {formatPhone(a.phone)} · 알림 수신 {a.agree_marketing?"동의":"미동의"}</details></div>
   {a.user_id!==uid&&<div>{actions.map(([status,label])=><button key={status} disabled={a.approval_status===status} onClick={()=>review(a.user_id,status)}>{label}</button>)}</div>}
  </div>)}
  <p role="status">{msg}</p>
 </section>;
}

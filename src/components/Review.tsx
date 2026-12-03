import {useCallback,useState} from "react";
import {db,errorText,useLive} from "../data";
import type {Status} from "../data";
import {formatPhone} from "../../shared/identity.mjs";
import {AdminBadge} from "./AdminBadge";

const actions:[Status,string][]=[["approved","승인"],["rejected","거절"],["suspended","정지"]];
const statusText:Record<Status,string>={pending:"승인 대기",approved:"승인",rejected:"거절",suspended:"정지"};

export function Review({uid}:{uid:string}){
 const {data,error,reload}=useLive(useCallback(()=>db.listAccounts(),[]));
 const [msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 async function review(id:string,status:Status){if(busy)return;setBusy(true);try{await db.reviewAccount(id,status);setMsg("처리 완료");await reload();}catch(e){setMsg(errorText(e));}finally{setBusy(false);}}
 return <section className="panel">
  <h1>회원 승인 관리</h1>
  <p>새로 가입한 회원이 여기에 승인 대기로 나타납니다.</p>
  {(data??[]).map(a=><div className="member" key={a.user_id}>
   <div>{a.is_admin&&<AdminBadge/>}<b>{a.name}</b> · {statusText[a.approval_status]}<code className="wrap">{a.email}</code><details><summary>식별 정보 (필요 시 확인)</summary>{a.birth_date} · {formatPhone(a.phone)} · 알림 수신 {a.agree_marketing?"동의":"미동의"}</details></div>
   {a.user_id!==uid&&<div>{actions.map(([status,label])=><button key={status} disabled={busy||a.approval_status===status} onClick={()=>review(a.user_id,status)}>{label}</button>)}</div>}
  </div>)}
  <p role="status">{msg||error}</p>
 </section>;
}

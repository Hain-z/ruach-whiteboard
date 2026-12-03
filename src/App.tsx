import {useCallback,useEffect,useState} from "react";
import {allowLeave,db,errorText,useLive} from "./data";
import {Auth} from "./components/Auth";
import {Workspace} from "./components/Workspace";

const statusText={pending:"관리자 승인 대기",rejected:"가입 거절",suspended:"계정 정지",approved:"승인"};

export function App(){
 const [uid,setUid]=useState<string|null|undefined>(undefined);
 useEffect(()=>db.onSession(setUid),[]);
 if(uid===undefined)return <main className="auth">인증 확인 중…</main>;
 return uid?<AccountGate key={uid} uid={uid}/>:<Auth/>;
}

function AccountGate({uid}:{uid:string}){
 const {data:account,error,ready,reload}=useLive(useCallback(()=>db.getAccount(uid),[uid]));
 const [msg,setMsg]=useState("");
 async function logout(){if(!allowLeave())return;try{await db.signOut();}catch(e){setMsg(errorText(e));}}
 if(!ready)return <main className="auth">계정 상태 확인 중…</main>;
 if(!account||account.approval_status!=="approved")return <main className="auth"><h1>계정 상태</h1><p>{account?statusText[account.approval_status]:"회원 정보 없음"}</p><p>{account?.name}</p><code>{account?.email}</code><p role="status">{msg||error}</p><button onClick={()=>void reload()}>승인 상태 새로고침</button> <button onClick={logout}>로그아웃</button></main>;
 return <Workspace account={account} logout={logout}/>;
}

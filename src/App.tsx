import {useCallback,useState} from "react";
import {allowLeave,db,errorText,session,useSync} from "./data";
import type {Account} from "./data";
import {Auth} from "./components/Auth";
import {Workspace} from "./components/Workspace";

const statusText={pending:"관리자 승인 대기",rejected:"가입 거절",suspended:"계정 정지",approved:"승인"};

export function App(){
 const [uid,setUid]=useState(session.get),[account,setAccount]=useState<Account|null>(null),[msg,setMsg]=useState("");
 const load=useCallback(()=>{try{setAccount(uid?db.getAccount(uid):null);setMsg("");}catch(e){setAccount(null);setMsg(errorText(e));}},[uid]);
 useSync(load);
 function login(id:string){session.set(id);setAccount(db.getAccount(id));setUid(id);}
 function logout(){if(!allowLeave())return;session.set(null);setAccount(null);setUid(null);}
 if(!uid)return <Auth onLogin={login}/>;
 if(!account||account.user_id!==uid||account.approval_status!=="approved")return <main className="auth"><h1>계정 상태</h1><p>{account?statusText[account.approval_status]:"회원 정보 없음"}</p><p>{account?.name}</p><code>{account?.login_id}</code><p role="status">{msg}</p><button onClick={load}>승인 상태 새로고침</button> <button onClick={logout}>로그아웃</button></main>;
 return <Workspace key={uid} account={account} logout={logout}/>;
}

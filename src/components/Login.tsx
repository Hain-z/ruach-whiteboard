import {useState} from "react";
import type {FormEvent} from "react";
import {db,errorText} from "../data";
import {PasswordInput} from "./PasswordInput";

export function Login({initialEmail}:{initialEmail:string}){
 const [email,setEmail]=useState(initialEmail),[password,setPassword]=useState(""),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){
  e.preventDefault();if(busy)return;setBusy(true);setMsg("");
  // On success the session listener replaces this screen.
  try{await db.signIn(email,password);}
  catch(e){setMsg(errorText(e));setPassword("");setBusy(false);}
 }
 return <form onSubmit={submit}>
  <label>이메일<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username"/></label>
  <label htmlFor="login-password">비밀번호</label>
  <PasswordInput id="login-password" required value={password} onChange={setPassword} autoComplete="current-password"/>
  <button className="primary" disabled={busy}>{busy?"처리 중…":"로그인"}</button>
  <p className="error" role="alert">{msg}</p>
 </form>;
}

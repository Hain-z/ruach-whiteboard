import {useState} from "react";
import type {FormEvent} from "react";
import {db,errorText} from "../data";

export function Auth({onLogin}:{onLogin:(uid:string)=>void}){
 const [signup,setSignup]=useState(()=>{try{return !db.hasAccounts();}catch{return false;}});
 const [login,setLogin]=useState(""),[name,setName]=useState(""),[birth,setBirth]=useState(""),[last,setLast]=useState(""),[pw,setPw]=useState(""),[confirm,setConfirm]=useState(""),[consent,setConsent]=useState(false),[issued,setIssued]=useState(""),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){
  e.preventDefault();if(busy)return;setBusy(true);setMsg("");
  try{
   if(signup){
    const result=await db.signup({name,birth_date:birth,phone_last4:last,password:pw,password_confirm:confirm,consent});
    setIssued(result.login_id);setLogin(result.login_id);setSignup(false);
    setMsg(result.is_admin?"첫 계정이라 관리자로 승인되었습니다. ID를 보관하고 로그인하세요.":"가입 신청 완료. 관리자 승인 후 보드를 사용할 수 있습니다.");
   }else onLogin(await db.signIn(login,pw));
  }catch(e){setMsg(errorText(e));}
  finally{setPw("");setConfirm("");setBusy(false);}
 }
 function toggle(){setSignup(!signup);setMsg("");setPw("");setConfirm("");}
 return <main className="auth">
  <div className="brand">RUACH <small>WHITEBOARD</small></div>
  <h1>{signup?"회원가입":"로그인"}</h1>
  <p>로컬 미리보기 · 데이터는 이 브라우저에만 저장됩니다</p>
  {issued&&<div className="notice"><b>발급된 로그인 ID</b><code>{issued}</code><button onClick={()=>navigator.clipboard.writeText(issued).then(()=>setMsg("ID 복사 완료")).catch(()=>setMsg("ID를 직접 복사하세요."))}>복사</button><p>ID 찾기 기능은 없습니다. 따로 보관하세요.</p></div>}
  <form onSubmit={submit}>
   {signup?<>
    <label>이름<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label>
    <label>생년월일<input type="date" required min="1900-01-01" max={new Date().toISOString().slice(0,10)} value={birth} onChange={e=>setBirth(e.target.value)}/></label>
    <label>휴대전화 뒤 4자리<input inputMode="numeric" pattern="[0-9]{4}" required maxLength={4} value={last} onChange={e=>setLast(e.target.value)} placeholder="0123"/></label>
   </>:<label>로그인 ID<input required value={login} onChange={e=>setLogin(e.target.value)} autoComplete="username"/></label>}
   <label>비밀번호<input required type="password" minLength={8} value={pw} onChange={e=>setPw(e.target.value)} autoComplete={signup?"new-password":"current-password"}/></label>
   {signup&&<>
    <label>비밀번호 확인<input required type="password" minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password"/></label>
    <details><summary>개인정보 처리 안내 (로컬 테스트용 초안)</summary><p>이름·생년월일·전화번호 뒤 4자리는 이 브라우저의 저장소에만 보관되며 외부로 전송되지 않습니다. 테스트에는 실제 정보 대신 가상의 값을 사용하세요.</p></details>
    <label className="check"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>테스트용 개인정보 처리 안내에 동의합니다.</label>
   </>}
   <button className="primary" disabled={busy}>{busy?"처리 중…":signup?"가입 신청":"로그인"}</button>
  </form>
  <button className="link" onClick={toggle}>{signup?"로그인으로":"회원가입"}</button>
  <p role="status">{msg}</p>
 </main>;
}

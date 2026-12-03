import {useState} from "react";
import {db} from "../data";
import {Login} from "./Login";
import {Signup} from "./Signup";

export function Auth({onLogin}:{onLogin:(uid:string)=>void}){
 const [signup,setSignup]=useState(()=>{try{return !db.hasAccounts();}catch{return false;}});
 const [email,setEmail]=useState(""),[notice,setNotice]=useState("");
 function toggle(){setSignup(!signup);setNotice("");}
 function done(address:string,message:string){setEmail(address);setNotice(message);setSignup(false);}
 return <main className="auth">
  <div className="brand">RUACH <small>WHITEBOARD</small></div>
  <h1>{signup?"회원가입":"로그인"}</h1>
  <p>미리보기 · 데이터는 이 브라우저에만 저장됩니다</p>
  <p className="notice"><b>시험용 사이트입니다.</b> 실제 개인정보나 다른 곳에서 쓰는 비밀번호를 입력하지 마세요.</p>
  {notice&&<p className="notice" role="status">{notice}</p>}
  {signup?<Signup onDone={done}/>:<Login initialEmail={email} onLogin={onLogin}/>}
  <button className="link" onClick={toggle}>{signup?"이미 계정이 있어요 · 로그인":"회원가입"}</button>
 </main>;
}

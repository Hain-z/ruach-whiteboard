import {useState} from "react";
import {Login} from "./Login";
import {Signup} from "./Signup";

export function Auth(){
 const [signup,setSignup]=useState(false),[email,setEmail]=useState(""),[notice,setNotice]=useState("");
 function toggle(){setSignup(!signup);setNotice("");}
 function confirmEmail(address:string){setEmail(address);setNotice("가입 확인 메일을 보냈습니다. 메일에서 인증한 뒤 로그인하세요.");setSignup(false);}
 return <main className="auth">
  <div className="brand">RUACH <small>WHITEBOARD</small></div>
  <h1>{signup?"회원가입":"로그인"}</h1>
  <p>내부 협업 공간 · 승인된 회원만 사용</p>
  <p className="notice"><b>시험 운영 중입니다.</b> 실제 개인정보나 다른 곳에서 쓰는 비밀번호를 입력하지 마세요.</p>
  {notice&&<p className="notice" role="status">{notice}</p>}
  {signup?<Signup onConfirmEmail={confirmEmail}/>:<Login initialEmail={email}/>}
  <button className="link" onClick={toggle}>{signup?"이미 계정이 있어요 · 로그인":"회원가입"}</button>
 </main>;
}

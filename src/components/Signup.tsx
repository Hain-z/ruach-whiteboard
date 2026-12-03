import {useState} from "react";
import type {FormEvent,ReactNode} from "react";
import {db,errorText} from "../data";
import type {SignupInput} from "../data";
import {emailError,formatPhone,passwordRules,signupErrors} from "../../shared/identity.mjs";
import {PasswordInput} from "./PasswordInput";

type Field=keyof SignupInput;
const empty:SignupInput={email:"",password:"",password_confirm:"",name:"",birth_date:"",phone:"",agree_terms:false,agree_privacy:false,agree_marketing:false};

// 초안 문구입니다. 실제 모집 전에 운영자 정보와 보유 기간을 확정하고 검토를 받아야 합니다.
const agreements:{key:"agree_terms"|"agree_privacy"|"agree_marketing";label:string;required:boolean;body:string}[]=[
 {key:"agree_terms",label:"이용약관 동의",required:true,body:"Ruach Whiteboard는 내부 협업을 위한 공간입니다. 타인의 계정을 사용하거나 권리를 침해하는 내용을 올리면 이용이 제한될 수 있습니다. 가입 후 관리자 승인을 받아야 보드를 사용할 수 있습니다."},
 {key:"agree_privacy",label:"개인정보 수집·이용 동의",required:true,body:"수집 항목: 이메일, 이름, 생년월일, 휴대전화 번호. 목적: 로그인, 가입 심사, 회원 구분. 보관: 현재 미리보기에서는 이 브라우저에만 저장되며 사이트 데이터를 지우면 삭제됩니다. 동의를 거부할 수 있으나 가입이 제한됩니다."},
 {key:"agree_marketing",label:"알림 수신 동의",required:false,body:"새 기능과 일정 안내를 이메일 또는 문자로 받습니다. 동의하지 않아도 가입할 수 있습니다. 현재 미리보기에서는 발송하지 않습니다."},
];

export function Signup({onDone}:{onDone:(email:string,message:string)=>void}){
 const [form,setForm]=useState(empty),[touched,setTouched]=useState<Partial<Record<Field,boolean>>>({}),[submitted,setSubmitted]=useState(false),[checked,setChecked]=useState<{email:string;taken:boolean}|null>(null),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const errors=signupErrors(form) as Partial<Record<Field,string>>;
 const duplicate=checked?.email===form.email&&checked.taken;
 if(duplicate)errors.email="이미 가입된 이메일입니다.";
 const shown=(key:Field)=>(submitted||touched[key])?errors[key]??"":"";
 const set=<K extends Field>(key:K,value:SignupInput[K])=>{setForm(f=>({...f,[key]:value}));setMsg("");};
 const touch=(key:Field)=>setTouched(t=>({...t,[key]:true}));
 const props=(key:Field)=>({id:"signup-"+key,onBlur:()=>touch(key),"aria-invalid":!!shown(key),"aria-describedby":"signup-"+key+"-error"});
 const all=agreements.every(a=>form[a.key]);

 function checkEmail(){
  touch("email");
  if(emailError(form.email))return;
  try{setChecked({email:form.email,taken:db.isEmailTaken(form.email)});}catch(e){setMsg(errorText(e));}
 }
 async function submit(e:FormEvent){
  e.preventDefault();if(busy)return;setSubmitted(true);setMsg("");
  const first=Object.keys(errors)[0];
  if(first){document.getElementById("signup-"+first)?.focus();return;}
  setBusy(true);
  try{
   const result=await db.signup(form);
   onDone(result.email,result.is_admin?"첫 계정이라 관리자로 승인되었습니다. 로그인하세요.":"가입 신청이 완료되었습니다. 관리자 승인 후 보드를 사용할 수 있습니다.");
  }catch(e){setMsg(errorText(e));setBusy(false);}
 }
 // Called as a function, not rendered as a component, so inputs keep focus between renders.
 function field(key:Field,label:string,control:ReactNode,hint?:ReactNode){
  return <div className="field">
   <label htmlFor={"signup-"+key}>{label} <em>*</em></label>
   {control}{hint}
   <small className="error" id={"signup-"+key+"-error"} aria-live="polite">{shown(key)}</small>
  </div>;
 }

 return <form noValidate onSubmit={submit}>
  <p className="hint"><em>*</em> 필수 입력</p>
  <fieldset><legend>계정 정보</legend>
   {field("email","이메일 (로그인 ID)",
    <span className="with-button"><input {...props("email")} type="email" maxLength={254} value={form.email} onChange={e=>set("email",e.target.value)} autoComplete="username" placeholder="name@example.com"/><button type="button" onClick={checkEmail}>중복 확인</button></span>,
    checked?.email===form.email&&!checked.taken&&<small className="ok">사용할 수 있는 이메일입니다.</small>)}
   {field("password","비밀번호",
    <PasswordInput {...props("password")} value={form.password} onChange={v=>set("password",v)} autoComplete="new-password"/>,
    <ul className="rules">{passwordRules(form.password).map(r=><li key={r.label} className={r.met?"ok":""}>{r.met?"✓":"○"} {r.label}</li>)}</ul>)}
   {field("password_confirm","비밀번호 확인",
    <PasswordInput {...props("password_confirm")} value={form.password_confirm} onChange={v=>set("password_confirm",v)} autoComplete="new-password"/>,
    !!form.password_confirm&&form.password===form.password_confirm&&<small className="ok">비밀번호가 일치합니다.</small>)}
  </fieldset>
  <fieldset><legend>회원 정보</legend>
   {field("name","이름",<input {...props("name")} maxLength={80} value={form.name} onChange={e=>set("name",e.target.value)} autoComplete="name"/>)}
   {field("birth_date","생년월일",<input {...props("birth_date")} type="date" min="1900-01-01" max={new Date().toISOString().slice(0,10)} value={form.birth_date} onChange={e=>set("birth_date",e.target.value)} autoComplete="bday"/>)}
   {field("phone","휴대전화 번호",<input {...props("phone")} type="tel" inputMode="numeric" value={form.phone} onChange={e=>set("phone",formatPhone(e.target.value))} autoComplete="tel-national" placeholder="010-1234-5678"/>)}
  </fieldset>
  <fieldset><legend>약관 동의</legend>
   <label className="check all"><input type="checkbox" checked={all} onChange={e=>{const v=e.target.checked;setForm(f=>({...f,agree_terms:v,agree_privacy:v,agree_marketing:v}));}}/>전체 동의 (선택 항목 포함)</label>
   {agreements.map(a=><div className="field" key={a.key}>
    <label className="check"><input {...props(a.key)} type="checkbox" checked={form[a.key]} onChange={e=>set(a.key,e.target.checked)}/>[{a.required?"필수":"선택"}] {a.label}</label>
    <details><summary>내용 보기 (초안)</summary><p>{a.body}</p></details>
    <small className="error" id={"signup-"+a.key+"-error"} aria-live="polite">{shown(a.key)}</small>
   </div>)}
  </fieldset>
  <button className="primary" disabled={busy}>{busy?"처리 중…":"가입 신청"}</button>
  <p className="error" role="alert">{msg||(submitted&&Object.keys(errors).length?"표시된 항목을 확인하세요.":"")}</p>
 </form>;
}

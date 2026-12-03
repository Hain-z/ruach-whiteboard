import {useState} from "react";
import type {InputHTMLAttributes} from "react";

type Props=Omit<InputHTMLAttributes<HTMLInputElement>,"onChange"|"type"|"value">&{value:string;onChange:(value:string)=>void};

export function PasswordInput({value,onChange,...rest}:Props){
 const [visible,setVisible]=useState(false);
 return <span className="with-button">
  <input {...rest} type={visible?"text":"password"} value={value} onChange={e=>onChange(e.target.value)}/>
  <button type="button" aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?"숨기기":"보기"}</button>
 </span>;
}

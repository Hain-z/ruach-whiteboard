import {useEffect,useRef,useState} from "react";
import type {PointerEvent as PE} from "react";
import {errorText} from "../data";
import type {Note,Patch,SaveResult} from "../data";
import {clampPosition} from "../logic.mjs";

const kinds:Record<string,string>={idea:"아이디어",problem:"문제",solution:"해결",action:"실행",metric:"지표"};
export const colors=["#fff1ad","#dbeafe","#d8f1df","#ffdce0","#e9d5ff","#ffffff"];
const colorNames=["노랑","파랑","초록","분홍","보라","흰색"];
const draftOf=(n:Note):Patch=>({content:n.content,kind:n.kind,color:n.color,position_x:n.position_x,position_y:n.position_y});
const differs=(a:Patch,b:Note)=>JSON.stringify(a)!==JSON.stringify(draftOf(b));

type Props={note:Note;editable:boolean;selected:boolean;save:(base:Note,patch:Partial<Patch>&{deleted_at?:string})=>Promise<SaveResult>;connect:()=>void};

export function NoteCard({note,editable,selected,save,connect}:Props){
 const [base,setBase]=useState(note),[draft,setDraft]=useState<Patch>(()=>draftOf(note)),[failure,setFailure]=useState(""),[conflict,setConflict]=useState<Note|null>(null),[dragging,setDragging]=useState(false);
 const [pending,setPending]=useState(false);
 const drag=useRef<{x:number;y:number;px:number;py:number}|null>(null),lock=useRef(false);
 const unsaved=differs(draft,base);
 // A newer version from someone else replaces a clean card, but never an unsaved draft.
 useEffect(()=>{if(note.version<=base.version||pending)return;if(unsaved){setConflict(note);setFailure("");}else{setBase(note);setDraft(draftOf(note));}},[note,base,unsaved,pending]);
 async function commit(remove=false){
  if(!editable||lock.current||conflict||dragging)return;
  lock.current=true;setPending(true);setFailure("");
  const sent=draft;
  try{
   const result=await save(base,remove?{...sent,deleted_at:new Date().toISOString()}:sent);
   // Inputs are read-only while saving, so the saved row can replace the draft.
   if(result.status==="saved"){setBase(result.row);setDraft(draftOf(result.row));}else setConflict(result.row);
  }catch(e){setFailure(errorText(e));}
  finally{lock.current=false;setPending(false);}
 }
 useEffect(()=>{if(!editable||!unsaved||pending||failure||conflict||dragging)return;const timer=window.setTimeout(()=>void commit(),700);return()=>clearTimeout(timer);},[draft,base,pending,failure,conflict,dragging,editable,unsaved]);
 function change(p:Partial<Patch>){setDraft(d=>({...d,...p}));setFailure("");}
 function start(e:PE<HTMLDivElement>){if(!editable||pending||conflict||e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,px:draft.position_x,py:draft.position_y};setDragging(true);}
 function move(e:PE<HTMLDivElement>){const d=drag.current;if(d)change({position_x:clampPosition(d.px+e.clientX-d.x,2400-note.width),position_y:clampPosition(d.py+e.clientY-d.y,1500-note.height)});}
 function end(e:PE<HTMLDivElement>){if(drag.current)move(e);drag.current=null;setDragging(false);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}
 function resolve(keepMine:boolean){if(!conflict)return;setBase(conflict);if(!keepMine)setDraft(draftOf(conflict));setConflict(null);setFailure("");}
 return <article data-unsaved={editable&&(unsaved||pending||!!conflict)} className={"note "+(selected?"chosen":"")} style={{left:draft.position_x,top:draft.position_y,width:note.width,minHeight:note.height,backgroundColor:draft.color}}>
  <div className="drag" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{drag.current=null;setDragging(false);}}>{kinds[draft.kind]} · v{base.version} {editable?"⋮⋮":""}</div>
  <textarea aria-label="메모 내용" value={draft.content} readOnly={!editable||pending} maxLength={20000} onChange={e=>change({content:e.target.value})}/>
  {editable&&<div className="note-tools">
   <select aria-label="분류" disabled={pending} value={draft.kind} onChange={e=>change({kind:e.target.value})}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <select aria-label="색상" disabled={pending} value={draft.color} onChange={e=>change({color:e.target.value})}>{colors.map((c,i)=><option key={c} value={c}>{colorNames[i]}</option>)}</select>
   <button disabled={pending||!!conflict} onClick={connect}>연결</button>
   <button disabled={pending||!!conflict} onClick={()=>{if(window.confirm("메모를 삭제할까요?"))void commit(true);}}>삭제</button>
  </div>}
  <small role="status">{pending?"저장 중…":failure||(conflict?"버전 충돌: 내 초안 유지":unsaved?"저장 대기":"저장됨")}</small>
  {conflict&&<div className="conflict"><p>최신 내용: {conflict.content.slice(0,120)||"빈 메모"}</p><button onClick={()=>resolve(false)}>최신 내용 사용</button><button onClick={()=>resolve(true)}>내 초안 재저장</button></div>}
  {failure&&!conflict&&editable&&<button onClick={()=>void commit()}>다시 저장</button>}
  {(failure||conflict)&&<button onClick={()=>navigator.clipboard.writeText(draft.content).catch(()=>{})}>초안 복사</button>}
 </article>;
}

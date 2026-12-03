import {useCallback,useState} from "react";
import {db,errorText,useLive} from "../data";
import type {Board,Note,Patch} from "../data";
import {Members} from "./Members";
import {NoteCard,colors} from "./NoteCard";

export function BoardView({board,uid}:{board:Board;uid:string}){
 const {data,error,ready,reload}=useLive(useCallback(()=>db.loadBoard(uid,board.id),[uid,board.id]));
 const [msg,setMsg]=useState(""),[source,setSource]=useState(""),[members,setMembers]=useState(false),[busy,setBusy]=useState(false);
 async function run(action:()=>Promise<unknown>){if(busy)return;setBusy(true);setMsg("");try{await action();await reload();}catch(e){setMsg(errorText(e));}finally{setBusy(false);}}
 const notes=data?.notes??[],edges=data?.edges??[],editable=!!data?.editable;
 const add=()=>run(()=>db.addNote(board.id,{position_x:30+(notes.length%7)*250,position_y:30+(Math.floor(notes.length/7)%6)*210,color:colors[0]}));
 function connect(id:string){
  if(!source){setSource(id);setMsg("연결할 대상 메모의 '연결'을 누르세요.");return;}
  setSource("");setMsg("");
  if(source!==id)void run(()=>db.addConnection(board.id,source,id));
 }
 async function save(base:Note,patch:Partial<Patch>&{deleted_at?:string}){const result=await db.saveNote(board.id,base.id,base.version,patch);void reload();return result;}
 const label=(id:string)=>notes.find(n=>n.id===id)?.content.slice(0,25)||"빈 메모";
 return <>
  <div className="boardbar">
   <div><h1>{board.title}</h1><small>{!ready?"로딩":!data?"접근 제한":editable?"편집 가능":"읽기 전용"}</small></div>
   <div className="tools">{editable&&<button className="primary" disabled={busy} onClick={add}>＋ 포스트잇</button>}{data?.owner&&<button onClick={()=>setMembers(!members)}>참여자 관리</button>}{source&&<button onClick={()=>{setSource("");setMsg("");}}>연결 취소</button>}</div>
  </div>
  <p className="status" role="status">{msg||error||"변경 후 0.7초 자동 저장 · 다른 사람의 변경도 자동 반영"}</p>
  {data?.owner&&members&&<Members boardId={board.id} uid={uid}/>}
  {data&&<>
   <div className="canvas-scroll"><div className="canvas">
    <svg className="edges" width="2400" height="1500">
     <defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#64748b"/></marker></defs>
     {edges.map(e=>{const a=notes.find(n=>n.id===e.source_note_id)!,b=notes.find(n=>n.id===e.target_note_id)!;return <line key={e.id} x1={a.position_x+a.width/2} y1={a.position_y+a.height/2} x2={b.position_x+b.width/2} y2={b.position_y+b.height/2} stroke="#64748b" strokeWidth="2" markerEnd="url(#arrow)"/>;})}
    </svg>
    {notes.map(n=><NoteCard key={n.id} note={n} editable={editable} selected={source===n.id} save={save} connect={()=>connect(n.id)}/>)}
   </div></div>
   <details className="edge-list"><summary>연결선 관리 ({edges.length})</summary>{edges.map(e=><div key={e.id}>{label(e.source_note_id)} → {label(e.target_note_id)} {editable&&<button disabled={busy} onClick={()=>void run(()=>db.removeConnection(board.id,e.id))}>삭제</button>}</div>)}</details>
  </>}
 </>;
}

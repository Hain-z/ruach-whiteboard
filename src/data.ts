import {useCallback,useEffect,useRef,useState} from "react";
import {createClient} from "@supabase/supabase-js";
import {AccessDenied,connectLiveUpdates,createApi,errorMessage} from "./api.mjs";
import {SUPABASE_PUBLISHABLE_KEY,SUPABASE_URL} from "./config.mjs";

export type Status="pending"|"approved"|"rejected"|"suspended";
export type Role="editor"|"viewer";
export type Account={user_id:string;email:string;name:string;birth_date:string;phone:string;agree_marketing:boolean;is_admin:boolean;approval_status:Status;created_at:string};
export type SignupInput={email:string;password:string;password_confirm:string;name:string;birth_date:string;phone:string;agree_terms:boolean;agree_privacy:boolean;agree_marketing:boolean};
export type Space={id:string;owner_id:string;name:string};
export type Board={id:string;workspace_id:string;title:string};
export type Note={id:string;board_id:string;content:string;kind:string;color:string;position_x:number;position_y:number;width:number;height:number;version:number;deleted_at:string|null};
export type Edge={id:string;source_note_id:string;target_note_id:string};
export type Patch=Pick<Note,"content"|"kind"|"color"|"position_x"|"position_y">;
export type SaveResult={status:"saved"|"conflict";row:Note};
export type BoardData={owner:boolean;editable:boolean;notes:Note[];edges:Edge[]};
export type MemberData={members:{user_id:string;role:Role;name:string}[];candidates:{user_id:string;name:string;email:string}[]};

interface Api{
 signup(input:SignupInput):Promise<{email:string;signedIn:boolean}>;
 signIn(email:string,password:string):Promise<void>;
 signOut():Promise<void>;
 onSession(listener:(uid:string|null)=>void):()=>void;
 getAccount(uid:string):Promise<Account|null>;
 listAccounts():Promise<Account[]>;
 reviewAccount(target:string,status:Status):Promise<void>;
 listSpaces():Promise<Space[]>;
 listBoards():Promise<Board[]>;
 createSpace(name:string):Promise<Space>;
 createBoard(spaceId:string,title:string):Promise<Board>;
 listMembers(uid:string,boardId:string):Promise<MemberData>;
 assignMember(boardId:string,target:string,role:Role):Promise<void>;
 revokeMember(boardId:string,target:string):Promise<void>;
 loadBoard(uid:string,boardId:string):Promise<BoardData>;
 addNote(boardId:string,fields:Partial<Patch>):Promise<Note>;
 saveNote(boardId:string,noteId:string,version:number,patch:Partial<Patch>&{deleted_at?:string}):Promise<SaveResult>;
 addConnection(boardId:string,source:string,target:string):Promise<void>;
 removeConnection(boardId:string,connectionId:string):Promise<void>;
 subscribe(listener:()=>void):()=>void;
}

const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
connectLiveUpdates(client);
export const db=createApi(client) as unknown as Api;

export const errorText=(e:unknown)=>errorMessage(e);
export const allowLeave=()=>!document.querySelector("[data-unsaved=true]")||window.confirm("저장되지 않은 변경이 있습니다. 화면을 이동할까요?");

/**
 * Loads data, then reloads it whenever the database changes. `fetcher` must be memoized.
 * A temporary failure keeps the last data (and unsaved drafts); lost access clears it.
 */
export function useLive<T>(fetcher:()=>Promise<T>){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState(""),[ready,setReady]=useState(false);
 const latest=useRef(0);
 const reload=useCallback(async()=>{
  const turn=++latest.current;
  try{const result=await fetcher();if(turn===latest.current){setData(()=>result);setError("");setReady(true);}}
  catch(e){if(turn===latest.current){if(e instanceof AccessDenied)setData(null);setError(errorText(e));setReady(true);}}
 },[fetcher]);
 useEffect(()=>{void reload();const stop=db.subscribe(()=>void reload());return()=>{++latest.current;stop();};},[reload]);
 return {data,error,ready,reload};
}

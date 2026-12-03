import {useEffect} from "react";
import {createStore,STORAGE_KEY} from "./store.mjs";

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

interface Store{
 signup(input:SignupInput):Promise<{email:string;is_admin:boolean}>;
 signIn(email:string,password:string):Promise<string>;
 isEmailTaken(email:string):boolean;
 hasAccounts():boolean;
 getAccount(uid:string):Account|null;
 listAccounts(uid:string):Account[];
 reviewAccount(uid:string,target:string,status:Status):void;
 listSpaces(uid:string):Space[];
 listBoards(uid:string):Board[];
 createSpace(uid:string,name:string):Space;
 createBoard(uid:string,spaceId:string,title:string):Board;
 listMembers(uid:string,boardId:string):MemberData;
 assignMember(uid:string,boardId:string,target:string,role:Role):void;
 revokeMember(uid:string,boardId:string,target:string):void;
 loadBoard(uid:string,boardId:string):BoardData;
 addNote(uid:string,boardId:string,fields:Partial<Patch>):Note;
 saveNote(uid:string,boardId:string,noteId:string,version:number,patch:Partial<Patch>&{deleted_at?:string}):SaveResult;
 addConnection(uid:string,boardId:string,source:string,target:string):void;
 removeConnection(uid:string,boardId:string,connectionId:string):void;
}

export const db=createStore(window.localStorage) as unknown as Store;

// The session is per tab, so two tabs can be signed in as different members.
const SESSION_KEY="ruach-whiteboard:session";
export const session={
 get:()=>window.sessionStorage.getItem(SESSION_KEY),
 set:(uid:string|null)=>uid?window.sessionStorage.setItem(SESSION_KEY,uid):window.sessionStorage.removeItem(SESSION_KEY),
};

/** Runs `load` now and again whenever another tab changes the shared data. */
export function useSync(load:()=>void){
 useEffect(()=>{load();const onChange=(e:StorageEvent)=>{if(e.key===STORAGE_KEY||e.key===null)load();};window.addEventListener("storage",onChange);return()=>window.removeEventListener("storage",onChange);},[load]);
}

export const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
export const allowLeave=()=>!document.querySelector("[data-unsaved=true]")||window.confirm("저장되지 않은 변경이 있습니다. 화면을 이동할까요?");

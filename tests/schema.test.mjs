// Runs the real migration in an in-memory Postgres with a minimal stand-in for
// Supabase's auth schema and default privileges, then exercises row level security.
import {test,before} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";

const sql=path=>readFileSync(new URL(path,import.meta.url),"utf8");
let pg,admin,member,outsider,space,board,note;

async function signup(email,patch={}){
 const meta={name:"회원",birth_date:"1995-03-15",phone:"01000000000",agree_terms:true,agree_privacy:true,agree_marketing:false,...patch};
 const r=await pg.query("insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id",[email,meta]);
 return r.rows[0].id;
}
/** Runs one statement the way PostgREST would for a signed-in user (or an anonymous visitor). */
function as(uid,query,params=[]){
 return pg.transaction(async tx=>{
  await tx.exec(`set local role ${uid?"authenticated":"anon"}`);
  await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[uid??""]);
  return (await tx.query(query,params)).rows;
 });
}
const approve=(id,status="approved")=>as(admin,"update public.accounts set approval_status=$1 where user_id=$2 returning user_id",[status,id]);

before(async()=>{
 pg=new PGlite();
 await pg.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create publication supabase_realtime;
 `);
 await pg.exec(sql("../supabase/migrations/20261203140000_whiteboard_schema.sql"));
 admin=await signup("admin@example.com");member=await signup("member@example.com");outsider=await signup("outsider@example.com");
 await pg.exec(sql("../supabase/make-admin.sql").replace("YOUR_EMAIL@example.com","Admin@example.com"));
});

test("new accounts are pending and cannot promote themselves",async()=>{
 const sneaky=await signup("sneaky@example.com",{is_admin:true,approval_status:"approved"});
 const [row]=await as(sneaky,"select is_admin,approval_status from public.accounts");
 assert.deepEqual(row,{is_admin:false,approval_status:"pending"});
 await assert.rejects(as(sneaky,"update public.accounts set is_admin=true"),/permission denied/);
 assert.deepEqual(await as(sneaky,"update public.accounts set approval_status='approved' returning user_id"),[]);
});
test("signup without consent is rejected",async()=>{
 await assert.rejects(signup("noconsent@example.com",{agree_privacy:false}),/CONSENT_REQUIRED/);
});
test("anonymous visitors read nothing and members see only themselves",async()=>{
 await assert.rejects(as(null,"select * from public.accounts"),/permission denied/);
 assert.equal((await as(member,"select * from public.accounts")).length,1);
 assert.ok((await as(admin,"select * from public.accounts")).length>=3);
});
test("only administrators create workspaces and boards",async()=>{
 await approve(member);
 await assert.rejects(as(member,"insert into public.workspaces(name) values('x')"),/row-level security/);
 [space]=await as(admin,"insert into public.workspaces(name) values('팀') returning id");
 [board]=await as(admin,"insert into public.boards(workspace_id,title) values($1,'보드') returning id",[space.id]);
 assert.ok(board.id);
});
test("approval alone does not grant board access",async()=>{
 assert.deepEqual(await as(member,"select * from public.boards"),[]);
 await assert.rejects(as(member,"insert into public.notes(board_id) values($1)",[board.id]),/row-level security/);
});
test("pending accounts cannot be added to a board",async()=>{
 await assert.rejects(as(admin,"insert into public.board_members(board_id,user_id,role) values($1,$2,'editor')",[board.id,outsider]),/row-level security/);
});
test("viewers read but cannot write; editors can",async()=>{
 await as(admin,"insert into public.board_members(board_id,user_id,role) values($1,$2,'viewer')",[board.id,member]);
 [note]=await as(admin,"insert into public.notes(board_id,content) values($1,'처음') returning id,version",[board.id]);
 assert.equal((await as(member,"select * from public.notes")).length,1);
 assert.equal((await as(member,"select * from public.workspaces")).length,1);
 assert.deepEqual(await as(member,"update public.notes set content='x',version=2 returning id"),[]);
 // The app assigns roles with an upsert.
 await as(admin,"insert into public.board_members(board_id,user_id,role) values($1,$2,'editor') on conflict(board_id,user_id) do update set board_id=excluded.board_id,user_id=excluded.user_id,role=excluded.role returning user_id",[board.id,member]);
 assert.equal((await as(member,"update public.notes set content='수정',version=2 where id=$1 and version=1 returning id",[note.id])).length,1);
});
test("stale or version-less updates do not overwrite",async()=>{
 assert.deepEqual(await as(admin,"update public.notes set content='늦음',version=2 where id=$1 and version=1 returning id",[note.id]),[]);
 await assert.rejects(as(admin,"update public.notes set content='버전없음' where id=$1",[note.id]),/NOTE_VERSION_CONFLICT/);
});
test("connections are unique, need live notes, and notes soft-delete",async()=>{
 const [other]=await as(member,"insert into public.notes(board_id) values($1) returning id",[board.id]);
 const link=()=>as(member,"insert into public.connections(board_id,source_note_id,target_note_id) values($1,$2,$3) returning id",[board.id,note.id,other.id]);
 await link();
 await assert.rejects(link(),/connections_active_pair/);
 assert.equal((await as(member,"update public.notes set deleted_at=now(),version=2 where id=$1 returning id",[other.id])).length,1);
 await assert.rejects(as(member,"insert into public.connections(board_id,source_note_id,target_note_id) values($1,$2,$3)",[board.id,other.id,note.id]),/CONNECTION_ENDPOINT_NOT_ACTIVE/);
 await assert.rejects(as(member,"delete from public.notes"),/permission denied/);
});
test("suspension removes access at once",async()=>{
 await approve(member,"suspended");
 for(const table of ["workspaces","boards","board_members","notes","connections"])assert.deepEqual(await as(member,`select * from public.${table}`),[],table);
});

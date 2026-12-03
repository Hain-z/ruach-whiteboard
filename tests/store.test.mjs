import {test} from "node:test";
import assert from "node:assert/strict";
import {createStore,STORAGE_KEY} from "../src/store.mjs";

const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const person=(name,email=name+"@example.com")=>({email,name,birth_date:"1995-03-15",phone:"010-0000-0000",password:"ExamplePass123!",password_confirm:"ExamplePass123!",agree_terms:true,agree_privacy:true,agree_marketing:false});

async function setup(){
 const storage=memory(),db=createStore(storage);
 const a=await db.signup(person("관리자")),m=await db.signup(person("회원"));
 const admin=await db.signIn(a.email,"ExamplePass123!"),member=await db.signIn(m.email,"ExamplePass123!");
 const space=db.createSpace(admin,"팀"),board=db.createBoard(admin,space.id,"보드");
 return {db,storage,admin,member,board};
}
const join=(c,role)=>{c.db.reviewAccount(c.admin,c.member,"approved");c.db.assignMember(c.admin,c.board.id,c.member,role);};

test("first account is admin, later accounts wait for approval",async()=>{
 const {db,admin,member}=await setup();
 assert.equal(db.getAccount(admin).is_admin,true);
 assert.equal(db.getAccount(member).approval_status,"pending");
 assert.throws(()=>db.listSpaces(member));
 assert.throws(()=>db.reviewAccount(member,member,"approved"));
});
test("passwords are checked and never stored or returned in plain text",async()=>{
 const {db,storage,admin}=await setup();
 await assert.rejects(db.signIn(db.getAccount(admin).email,"wrong-password"));
 assert.equal(storage.getItem(STORAGE_KEY).includes("ExamplePass123!"),false);
 assert.equal("password_hash" in db.getAccount(admin),false);
});
test("an email can be registered once, regardless of case",async()=>{
 const {db}=await setup();
 assert.equal(db.isEmailTaken(" 회원@EXAMPLE.com "),true);
 await assert.rejects(db.signup(person("다른사람","회원@Example.com")),/이미 가입된/);
});
test("approval alone does not grant board access",async()=>{
 const c=await setup();
 c.db.reviewAccount(c.admin,c.member,"approved");
 assert.throws(()=>c.db.loadBoard(c.member,c.board.id));
 assert.deepEqual(c.db.listBoards(c.member),[]);
});
test("viewer reads but cannot write; revoke and suspend remove access",async()=>{
 const c=await setup();join(c,"viewer");
 assert.equal(c.db.loadBoard(c.member,c.board.id).editable,false);
 assert.throws(()=>c.db.addNote(c.member,c.board.id,{}));
 c.db.revokeMember(c.admin,c.board.id,c.member);
 assert.throws(()=>c.db.loadBoard(c.member,c.board.id));
 join(c,"editor");c.db.reviewAccount(c.admin,c.member,"suspended");
 assert.throws(()=>c.db.loadBoard(c.member,c.board.id));
});
test("stale save is a conflict and does not overwrite",async()=>{
 const c=await setup();join(c,"editor");
 const note=c.db.addNote(c.admin,c.board.id,{});
 assert.equal(c.db.saveNote(c.admin,c.board.id,note.id,1,{content:"먼저"}).status,"saved");
 const late=c.db.saveNote(c.member,c.board.id,note.id,1,{content:"나중"});
 assert.equal(late.status,"conflict");
 assert.equal(c.db.loadBoard(c.admin,c.board.id).notes[0].content,"먼저");
});
test("connections are unique and hidden with deleted notes",async()=>{
 const c=await setup();
 const x=c.db.addNote(c.admin,c.board.id,{}),y=c.db.addNote(c.admin,c.board.id,{});
 c.db.addConnection(c.admin,c.board.id,x.id,y.id);
 assert.throws(()=>c.db.addConnection(c.admin,c.board.id,x.id,y.id));
 c.db.saveNote(c.admin,c.board.id,y.id,1,{deleted_at:new Date().toISOString()});
 const data=c.db.loadBoard(c.admin,c.board.id);
 assert.equal(data.notes.length,1);assert.equal(data.edges.length,0);
});
test("unreadable data is not overwritten",async()=>{
 const storage=memory();storage.setItem(STORAGE_KEY,"{broken");
 await assert.rejects(createStore(storage).signup(person("회원")));
 assert.equal(storage.getItem(STORAGE_KEY),"{broken");
});

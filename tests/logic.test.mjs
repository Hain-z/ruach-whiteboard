import {test} from "node:test";
import assert from "node:assert/strict";
import {nextVersion,visibleEdges,clampPosition} from "../src/logic.mjs";
test("valid next version",()=>assert.equal(nextVersion(7),8));
test("invalid version rejected",()=>assert.throws(()=>nextVersion(0)));
test("deleted endpoints and edges hidden",()=>assert.deepEqual(visibleEdges([{id:"a"},{id:"b"},{id:"c",deleted_at:"now"}],[{id:"1",source_note_id:"a",target_note_id:"b"},{id:"2",source_note_id:"a",target_note_id:"c"},{id:"3",source_note_id:"a",target_note_id:"b",deleted_at:"now"}]).map(e=>e.id),["1"]));
test("drag bounds",()=>{assert.equal(clampPosition(-9,100),0);assert.equal(clampPosition(200,100),100);assert.equal(clampPosition(7.6,100),8)});

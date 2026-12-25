import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script=fileURLToPath(new URL("./rlg-merchant-grant-hash.mjs",import.meta.url));
const invoke=input=>spawnSync(process.execPath,[script],{input,encoding:"utf8"});
for(const [prefix,first] of [["A",0],["-",248],["_",252]]){
 test("canonical token prefix "+prefix+" produces only the expected hash",()=>{
  const bytes=Buffer.alloc(32);bytes[0]=first;
  const token=bytes.toString("base64url");
  assert.equal(token[0],prefix);
  const result=invoke(token);
  assert.equal(result.status,0);
  assert.equal(result.stdout,createHash("sha256").update("rlg-merchant-checkin-v1:"+token).digest("hex"));
  assert.equal(result.stderr,"");
 });
}
test("invalid and noncanonical tokens fail without emitting a hash or leaking input",()=>{
 for(const token of ["", "bad-token", "A".repeat(42)+"B", "A".repeat(43)+"\n"]){
  const result=invoke(token);
  assert.equal(result.status,1);
  assert.equal(result.stdout,"");
  assert.equal(result.stderr,"[E2E] Invalid synthetic merchant invitation shape\n");
 }
});

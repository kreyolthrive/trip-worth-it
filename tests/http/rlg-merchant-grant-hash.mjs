// Disposable QA only: token is supplied on stdin, never passed as a CLI argument.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const token=readFileSync(0,"utf8");
if(!/^[A-Za-z0-9_-]{43}$/.test(token)||Buffer.from(token,"base64url").toString("base64url")!==token){
 console.error("[E2E] Invalid synthetic merchant invitation shape");
 process.exit(1);
}
process.stdout.write(createHash("sha256").update("rlg-merchant-checkin-v1:"+token).digest("hex"));

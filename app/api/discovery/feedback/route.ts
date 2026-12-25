import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
// Retired writer. No storage path and no forwarding of old incomplete payloads.
export async function POST() {
  return NextResponse.json({error:"Feedback endpoint unavailable."},{status:404,headers:{"Cache-Control":"no-store, private"}});
}

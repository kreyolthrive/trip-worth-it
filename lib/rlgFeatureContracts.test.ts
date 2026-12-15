import {readFileSync} from "node:fs";
import path from "node:path";
import {describe,expect,it} from "vitest";
const read=(p:string)=>readFileSync(path.join(process.cwd(),p),"utf8");
describe("Passenger feedback and ambassador extension contracts",()=>{
 it("records feedback with RLS, restricted RPC and server-side rate limit",()=>{
  const migration=read("supabase/migrations/20261214090000_rlg_passenger_feedback.sql");
  expect(migration).toContain("enable row level security");
  expect(migration).toContain("revoke all on function public.rlg_submit_passenger_feedback");
  expect(migration).toContain("pg_advisory_xact_lock");
  expect(migration).toContain("Feedback rate limit reached");
 });
 it("offers optional feedback from the attributed QR landing journey",()=>{
  const page=read("app/miami/page.tsx");
  expect(page).toContain("PassengerFeedbackInvite");
  expect(page).toContain('href="/feedback"');
  expect(read("components/PassengerFeedbackInvite.tsx")).toContain('params.set("driver",driver)');
 });
 it("keeps reward claims unique and campaigns disabled pending explicit approval",()=>{
  const sql=read("supabase/migrations/20261214091000_rlg_ambassador_enrollment.sql");
  expect(sql).toContain("unique(campaign_rule_id,source_event_key)");
  expect(sql).toContain("is_approved boolean not null default false");
  expect(sql).toContain("enable row level security");
 });
 it("requires authentication for administrative feedback and ambassador views",()=>{
  expect(read("app/internal/feedback/route.ts")).toContain("isRlgAdmin()");
  expect(read("app/internal/ambassadors/route.ts")).toContain("isRlgAdmin()");
 });
 it("requires server-only database secrets for passenger feedback",()=>{
  const endpoint=read("app/api/feedback/route.ts");
  expect(endpoint).toContain("SUPABASE_SERVICE_ROLE_KEY");
  expect(endpoint).toContain("FEEDBACK_ABUSE_SALT");
  expect(endpoint).toContain('request.headers.get("content-type")');
 });
});

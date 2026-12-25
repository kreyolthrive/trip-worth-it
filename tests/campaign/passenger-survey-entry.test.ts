import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { describe, it } from "vitest";

const experience=readFileSync("components/RideDiscoveryExperience.tsx","utf8");
const feedback=readFileSync("components/PilotFeedbackForm.tsx","utf8");
const page=readFileSync("app/discover/page.tsx","utf8");
const legacy=readFileSync("app/api/discovery/feedback/route.ts","utf8");

describe("passenger survey entry and local support copy",()=>{
  it("includes the requested message without claiming a transaction or reward",()=>{
    assert.ok(experience.includes("Help us support local businesses."));
    assert.ok(experience.includes("If you visit a business you discovered here, please let them know you found it through <strong>Rider Local Guide</strong>."));
    assert.ok(experience.includes("Your support helps us improve your discovery experience and give remarkable local businesses the visibility they deserve."));
  });
  it("surfaces one canonical passenger survey and retains the driver and business entry links",()=>{
    assert.ok(experience.includes('id="passenger-feedback"'));
    assert.equal((experience.match(/<PilotFeedbackForm\s/g) ?? []).length,1);
    assert.equal((experience.match(/<DiscoveryFeedback\s/g) ?? []).length,0);
    assert.ok(experience.includes('kind="passenger"'));
    assert.ok(experience.includes("eligible.filter(place => place.partnerApproved)"));
    assert.ok(experience.includes("businesses={surveyBusinesses.map("));
    assert.ok(experience.includes('href="/driver-survey"'));
    assert.ok(experience.includes('href="/business-pilot"'));
  });
  it("keeps QA persistence separate from visual Preview",()=>{
    assert.ok(page.includes("!!feedbackConfig(process.env) && (await cookies()).has(PLACEMENT_COOKIE)"));
    assert.ok(page.includes("surveyPreviewEnabled={passengerDiscoveryPreview("));
    assert.ok(experience.includes("const surveyVisible = feedbackEnabled || surveyPreviewEnabled"));
    assert.ok(experience.includes("previewOnly={!feedbackEnabled}"));
    assert.ok(feedback.includes("Survey preview only · Responses are not saved"));
    assert.ok(feedback.includes("event.preventDefault(); if (previewOnly ||"));
    assert.ok(feedback.includes('{!previewOnly && <button type="submit"'));
    assert.ok(feedback.includes('fetch("/api/pilot-feedback"'));
    assert.ok(!feedback.includes('fetch("/api/discovery/feedback"'));
  });
  it("keeps the retired feedback writer unavailable with no second storage path",()=>{
    assert.ok(legacy.includes("status:404"));
    assert.ok(!/\bfetch\s*\(/.test(legacy));
    assert.ok(!legacy.includes("SUPABASE"));
    assert.ok(!legacy.includes("submitQaFeedback"));
  });
});

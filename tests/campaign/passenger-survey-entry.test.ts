import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
const experience=readFileSync("components/RideDiscoveryExperience.tsx","utf8");
const feedback=readFileSync("components/DiscoveryFeedback.tsx","utf8");
const page=readFileSync("app/discover/page.tsx","utf8");
describe("passenger survey entry and local support copy",()=>{
  it("includes the requested message without claiming a transaction or reward",()=>{
    expect(experience).toContain("Help us support local businesses.");
    expect(experience).toContain("If you visit a business you discovered here, please let them know you found it through <strong>Rider Local Guide</strong>.");
    expect(experience).toContain("Your support helps us improve your discovery experience and give remarkable local businesses the visibility they deserve.");
  });
  it("surfaces a single business survey and the existing driver recruitment entry",()=>{
    expect(experience).toContain('id="passenger-feedback"');
    expect(experience.match(/<DiscoveryFeedback /g)).toHaveLength(1);
    expect(experience).toContain('href="/driver-survey"');
    expect(experience).toContain('href="/business-pilot"');
  });
  it("keeps QA persistence separate from visual Preview",()=>{
    expect(page).toContain("!!discoveryFeedbackConfig() && (await cookies()).has(PLACEMENT_COOKIE)");
    expect(experience).toContain("previewOnly={!feedbackEnabled}");
    expect(experience).toContain("Survey preview only. Responses are not collected in this environment.");
    expect(feedback).toContain("if (previewOnly ||");
    expect(feedback).toContain("{!previewOnly && <div");
    expect(feedback).toContain('fetch("/api/discovery/feedback"');
  });
});

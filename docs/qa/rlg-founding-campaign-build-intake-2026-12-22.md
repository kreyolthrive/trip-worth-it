# Rider Local Guide — founding pilot build and intake acceptance (2026-12-22)

## Accepted build from owner Mac

At Git commit `14f92b2`, the user executed `npm run build` and reported:

- **20 test files / 85 of 85 tests passed**, including two campaign-disclosure regressions.
- ESLint **0 errors / 2 warnings**, both existing `<img>` optimization warnings in mobile hero components.
- TypeScript and Next.js 16.5.3 production compilation passed; **19/19 static pages** generated.
- This is a **local code acceptance baseline**, not a deployment or live-driver release approval.

## Next draft-only hardening — requires Mac retest

Subsequent draft commits modified the public `/api/business-intake` endpoint:

- Reject a JSON body over 16 KiB, including chunked bodies without `Content-Length`.
- Limit text field sizes; reject non-string field input.
- Reject unsupported content types and unsafe website/logo URL schemes.
- Use a bounded five-second server-side PostgREST write with `return=minimal`.
- Return a generic `202 received_for_review` acknowledgement rather than echoing submitted owner email/phone or database row.
- Add API tests for size rejection, unsafe URL, input validation, non-PII response and unavailable storage.

**The new API changes have not been independently built or HTTP-tested on the owner's Mac.** Database-backed admission control, rate limiting, bot mitigation, and application abuse tests are still pending; field validation and response minimization do **not** solve automated spam or duplicate intake.

## Release decision

PR #11 remains **draft/unmerged**; do not deploy or enable real passenger QR rewards/commissions without reviewed ACL remediation, real mobile verification and pilot security acceptance. The accepted earlier QR/approval synthetic HTTP tests remain scoped to disposable QA.

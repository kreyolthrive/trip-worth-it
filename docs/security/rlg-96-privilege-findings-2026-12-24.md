# RLG audit — verified 96 permission findings (December 24, 2026)

**Status:** NO-GO, draft PR only; hosted Supabase untouched.

Owner executed the read-only diagnostic at commit 902d145 against the exact isolated local container `supabase_db_rlg-history-replay-dec24`, port `127.0.0.1:55432`. PostgreSQL returned **96 rows** and `ROLLBACK`.

Categorization of the raw 96 rows:
- 48 default ACL *privilege entries*, not 48 independent configuration defaults. These correspond to multiple grant types for postgres and supabase_admin, public-schema tables/sequences/functions, anon/authenticated.
- 24 broad table grant findings = 12 sensitive tables x two roles.
- 16 sensitive column grant findings = eight columns x two roles, including driver/lead contacts and Stripe account identifiers.
- 8 `PUBLIC` EXECUTE findings for general utility/trigger functions, not the admin/settlement SECURITY DEFINER functions.

No `RLS_DISABLED` findings, matching earlier catalog inventory of RLS enabled and zero policies. This makes ordinary role table reads deny rows on these tables, **but does not prove** the full data API, views or privileged RPCs safe. Effective table/column grants are real and may become dangerous with future policies. Broad defaults require provenance/ownership review before changes. Nothing from this inventory proves existing customer data were disclosed.

## Audit script usability improvement

At commit 046b9a7, `tests/db/rlg-release-privilege-findings-readonly.sql` groups the repeated default-ACL privilege entries by object category, owner and principal, and displays the distinct privilege types. This changes report layout/count, not database state or security. It has **not been independently rerun after that commit**.

## Next verification

Prioritize negative authorization tests using non-bypass roles, plus source analysis of service-role accesses and current SQL migration function call contracts, before adding new REVOKE or RLS-policy migrations. Avoid breaking anonymous passenger discovery while protecting sensitive operations. Use only disposable local datasets; do not touch hosted DB, release branch, actual billing, driver rewards or pilot QR distribution.

PR #11 remains draft, release NO-GO.

import { createHmac, timingSafeEqual } from "node:crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const AUDIENCE = "rlg-local-review-qa";
type Assertion = { sub: string; aud: string; iss: string; iat: number; exp: number };

export function verifyLocalQaOperatorAssertion(value: string | null, secret: string | undefined, nowSeconds = Math.floor(Date.now() / 1000)): string | null {
  // This is a synthetic, short-lived, independently keyed test assertion.
  // NOT a real IdP token or production authentication integration.
  if (!secret || secret.length < 48 || !value || value.length > 1100) return null;
  const parts = value.split(".");
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) ||
      !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) return null;
  const expected = createHmac("sha256", secret).update(parts[0]).digest();
  const supplied = Buffer.from(parts[1], "base64url");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  let claims: unknown;
  try { claims = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")); }
  catch { return null; }
  if (!claims || typeof claims !== "object" || Array.isArray(claims)) return null;
  const parsed = claims as Partial<Assertion>;
  if (parsed.iss !== "rlg-disposable-test-harness" || parsed.aud !== AUDIENCE ||
      typeof parsed.sub !== "string" || !UUID.test(parsed.sub) ||
      !Number.isInteger(parsed.iat) || !Number.isInteger(parsed.exp) ||
      parsed.iat! > nowSeconds + 15 || parsed.iat! < nowSeconds - 300 ||
      parsed.exp! <= nowSeconds || parsed.exp! > parsed.iat! + 300) return null;
  return parsed.sub;
}

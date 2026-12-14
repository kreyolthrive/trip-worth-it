import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

// Temporary closed-by-default operator boundary. Replace with SSO/RBAC before scale.
// Set both variables in the production environment and use HTTPS exclusively.
export function proxy(request: NextRequest) {
  const username = process.env.RLG_INTERNAL_USERNAME;
  const password = process.env.RLG_INTERNAL_PASSWORD;
  if (!username || !password) {
    return new NextResponse("Internal reports are unavailable.", { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Basic ") ? header.slice(6) : "";
  let authorized = false;
  try {
    const decoded = Buffer.from(token, "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    if (separator >= 0) {
      const inputUser = Buffer.from(decoded.slice(0, separator));
      const inputPass = Buffer.from(decoded.slice(separator + 1));
      const actualUser = Buffer.from(username);
      const actualPass = Buffer.from(password);
      authorized =
        inputUser.length === actualUser.length &&
        inputPass.length === actualPass.length &&
        timingSafeEqual(inputUser, actualUser) &&
        timingSafeEqual(inputPass, actualPass);
    }
  } catch { authorized = false; }
  if (!authorized) {
    return new NextResponse("Authentication required.", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="RLG Internal", charset="UTF-8"', "Cache-Control":"no-store" }
    });
  }
  return NextResponse.next();
}
export const config = { matcher: ["/internal/:path*"] };

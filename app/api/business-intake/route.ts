import { NextResponse } from "next/server";

type BusinessIntakePayload = {
  businessName?: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  category?: string;
  description?: string;
  website?: string;
  addressOrServiceArea?: string;
  offer?: string;
  preferredCta?: string;
  logoOrImageUrl?: string;
  notes?: string;
  consent?: boolean;
};

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function isValidUrl(value: string) {
  if (!value) return true;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const MAX_BODY_BYTES = 16384;
const MAX_FIELDS: Record<string, number> = {
  businessName: 140, ownerName: 120, phone: 40, email: 254,
  category: 80, description: 1500, website: 1024,
  addressOrServiceArea: 240, offer: 320, preferredCta: 60,
  logoOrImageUrl: 1024, notes: 1200,
};

async function readBoundedJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw new Error("too_large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("bad_json");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error("too_large");
      }
      chunks.push(value);
    }
    const data = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch (error) {
    if (error instanceof Error && error.message === "too_large") throw error;
    throw new Error("bad_json");
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "JSON content type required." }, { status: 415 });
  }
  let body: BusinessIntakePayload;

  try {
    const parsed = await readBoundedJson(request);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    body = parsed as BusinessIntakePayload;
  } catch (error) {
    if (error instanceof Error && error.message === "too_large") {
      return NextResponse.json({ error: "Submission is too large." }, { status: 413 });
    }
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  for (const [field, maximum] of Object.entries(MAX_FIELDS)) {
    const candidate = (body as Record<string, unknown>)[field];
    if (candidate !== undefined && (typeof candidate !== "string" || candidate.trim().length > maximum)) {
      return NextResponse.json({ error: "Invalid field length or type." }, { status: 400 });
    }
  }

  const businessName = clean(body.businessName);
  const ownerName = clean(body.ownerName);
  const phone = clean(body.phone);
  const email = clean(body.email);
  const category = clean(body.category);
  const description = clean(body.description);
  const website = clean(body.website);
  const addressOrServiceArea = clean(body.addressOrServiceArea);
  const offer = clean(body.offer);
  const preferredCta = clean(body.preferredCta);
  const logoOrImageUrl = clean(body.logoOrImageUrl);
  const notes = clean(body.notes);

  if (!businessName || !ownerName || !category || !description || !preferredCta) {
    return NextResponse.json(
      {
        error:
          "Business name, owner name, category, description, and CTA are required.",
      },
      { status: 400 }
    );
  }

  if (!phone && !email) {
    return NextResponse.json(
      { error: "Please provide at least a phone number or an email address." },
      { status: 400 }
    );
  }

  if (body.consent !== true) {
    return NextResponse.json(
      { error: "Consent is required to submit the business for the pilot." },
      { status: 400 }
    );
  }

  if (!isValidUrl(website) || !isValidUrl(logoOrImageUrl)) {
    return NextResponse.json(
      { error: "Links must use http or https." },
      { status: 400 }
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // Disposable local PostgREST parity with the existing QR HTTP QA runner.
  // Never accept remote URLs, Vercel, or a different local test key.
  const localQa = process.env.RLG_LOCAL_POSTGREST_QA === "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" &&
    !process.env.VERCEL && !process.env.VERCEL_ENV &&
    !!supabaseUrl && /^http:\/\/127\.0\.0\.1:[0-9]{2,5}\/?$/.test(supabaseUrl) &&
    !!serviceRoleKey && process.env.RLG_LOCAL_POSTGREST_KEY === serviceRoleKey &&
    serviceRoleKey.length >= 32;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      {
        error:
          "Business intake storage is not configured yet. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
      },
      { status: 503 }
    );
  }

  const record = {
    business_name: businessName,
    owner_name: ownerName,
    phone,
    email,
    category,
    business_description: description,
    website,
    address_or_service_area: addressOrServiceArea,
    offer,
    preferred_cta: preferredCta,
    logo_or_image_url: logoOrImageUrl,
    notes,
    consent_to_feature: true,
    source: "business_pilot_page",
    status: "new",
  };

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}${localQa ? "" : "/rest/v1"}/business_intake_leads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(record),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      // PostgREST emits 23505 for the isolated unique business/contact key.
      // A duplicate gets the same acknowledgment so the API cannot be used
      // to determine whether a business or contact already applied.
      // Treat only these explicit database codes specially, never arbitrary
      // conflicts or failures.
      if (localQa && (response.status === 409 || response.status === 400)) {
        let code = "";
        try {
          const errorBody: unknown = await response.json();
          if (errorBody && typeof errorBody === "object" && "code" in errorBody &&
              typeof errorBody.code === "string") code = errorBody.code;
        } catch { /* fail closed for invalid storage errors */ }
        if (code === "23505" && response.status === 409) {
          return NextResponse.json({ ok: true, status: "received_for_review" }, { status: 202 });
        }
        if (code === "P0001" && response.status === 400) {
          return NextResponse.json(
            { error: "Too many submissions. Please try again later." },
            { status: 429, headers: { "Retry-After": "3600" } }
          );
        }
      }
      console.error("[business-intake] storage rejected submission", response.status);
      return NextResponse.json({ error: "Submission could not be saved." }, { status: 502 });
    }
    // Never return stored contact information to unauthenticated callers.
    return NextResponse.json({ ok: true, status: "received_for_review" }, { status: 202 });
  } catch {
    console.error("[business-intake] storage unavailable");
    return NextResponse.json({ error: "Submission service is temporarily unavailable." }, { status: 503 });
  }
}


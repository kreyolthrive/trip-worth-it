#!/usr/bin/env node
/**
 * Historical structural DDL extractor for disposable migration diagnosis ONLY.
 * The 2026-08-19 snapshot contains overly broad anon/authenticated grants.
 * Extract ONLY known baseline table DDL, constraints and indexes; never replay
 * ownership, grants, default privileges, extensions, RLS policies or data.
 * This is NOT a production migration and cannot certify hosted Supabase.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve("supabase/schema-snapshots/20260819145556_remote_schema.sql");
const output = process.argv[2];
if (!output || !output.startsWith("/") || output.includes("\n")) {
  process.stderr.write("Usage: node tests/db/extract-structural-baseline.mjs /absolute/temp/path.sql\n");
  process.exit(2);
}
const snapshot = readFileSync(source, "utf8");
const tableMatches = [...snapshot.matchAll(/CREATE TABLE IF NOT EXISTS\s+"public"\."([a-z_]+)"\s*\([\s\S]*?^\);/gm)];
const approved = new Set([
  "business_actions", "business_impressions", "business_intake_leads",
  "driver_earnings", "drivers", "local_discovery_events",
  "pilot_events", "rlg_businesses",
]);
if (tableMatches.length !== approved.size ||
  tableMatches.some((match) => !approved.has(match[1])) ||
  new Set(tableMatches.map((match) => match[1])).size !== approved.size) {
  throw new Error("Foundational snapshot tables differ from the reviewed eight-table inventory");
}
const constraints = [...snapshot.matchAll(/ALTER TABLE ONLY "public"\."([a-z_]+)"\s+ADD CONSTRAINT[\s\S]*?;/gm)];
if (constraints.length < 10 || constraints.some((match) => !approved.has(match[1]))) {
  throw new Error("Foundational snapshot constraint inventory changed");
}
const indexes = [...snapshot.matchAll(/^CREATE (?:UNIQUE )?INDEX[\s\S]*?;/gm)];
if (indexes.length < 20) throw new Error("Foundational snapshot index inventory changed");

const structural = [
  "-- AUTOMATICALLY DERIVED FROM HISTORICAL SNAPSHOT FOR DISPOSABLE QA ONLY.",
  "-- NOT A MIGRATION. NO AUTHORIZATION, SUPABASE PLATFORM OR RLS CERTIFICATION.",
  "begin;",
  ...tableMatches.map((match) => match[0]),
  ...constraints.map((match) => match[0]),
  ...indexes.map((match) => match[0]),
  // Explicitly lock down by default. Never grant PUBLIC/anon/authenticated.
  ...[...approved].sort().map((table) =>
    `ALTER TABLE "public"."${table}" ENABLE ROW LEVEL SECURITY;\nREVOKE ALL ON TABLE "public"."${table}" FROM PUBLIC;`
  ),
  "commit;",
  "",
].join("\n\n");
if (/\bGRANT\b|\bALTER DEFAULT PRIVILEGES\b|\bSECURITY DEFINER\b|\bCREATE ROLE\b/i.test(structural)) {
  throw new Error("Rejected unsafe authorization DDL in diagnostic structural baseline");
}
writeFileSync(output, structural, { flag: "wx", mode: 0o600 });
process.stdout.write(`[BASELINE] Derived ${approved.size} historic tables, ${constraints.length} constraints and ${indexes.length} indexes; no grants. Diagnostic only.\n`);

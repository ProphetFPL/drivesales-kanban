#!/usr/bin/env node
/**
 * Creates (or promotes) the first workspace administrator. Run once per
 * environment, from a trusted machine, with the service-role key:
 *
 *   node --env-file=.env.local scripts/bootstrap-admin.mjs --email ana@drivesales.com --name "Ana Petrović" [--domain drivesales.com]
 *
 * Prints a temporary password; you choose your own at first sign-in.
 *
 * --domain also sets the company email domain lock (workspace.allowed_email_domain).
 */
import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { randomInt } from "node:crypto";

const { values } = parseArgs({
  options: { email: { type: "string" }, name: { type: "string" }, domain: { type: "string" } },
});
const email = values.email?.trim().toLowerCase();
const name = values.name?.trim();
if (!email || !name) {
  console.error(
    'Usage: node --env-file=.env.local scripts/bootstrap-admin.mjs --email you@company.com --name "Your Name" [--domain company.com]',
  );
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (e.g. in .env.local).");
  process.exit(1);
}
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

if (values.domain) {
  const domain = values.domain.trim().toLowerCase();
  if (!email.endsWith(`@${domain}`)) {
    console.error(`The admin email must be at @${domain}.`);
    process.exit(1);
  }
  const { error } = await admin.from("workspace").update({ allowed_email_domain: domain }).not("id", "is", null);
  if (error) throw error;
  console.log(`✓ Company email domain set to ${domain}`);
}

// Find or create the auth user.
let userId;
let tempPassword = null;
const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
if (existing) {
  userId = existing.id;
  console.log(`✓ Found existing account for ${email}`);
} else {
  const A = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const group = () => Array.from({ length: 4 }, () => A[randomInt(A.length)]).join("");
  tempPassword = `${group()}-${group()}-${group()}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error) throw error;
  userId = data.user.id;
  console.log(`✓ Created account for ${email}`);
}

const { error: roleError } = await admin
  .from("profiles")
  .update({ role: "workspace_admin", is_active: true, ...(tempPassword ? { must_change_password: true } : {}) })
  .eq("id", userId);
if (roleError) throw roleError;
console.log(`✓ ${name} is now a workspace administrator.`);
if (tempPassword) console.log(`  Sign in with ${email} and the temporary password: ${tempPassword}`);

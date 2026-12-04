#!/usr/bin/env node
/**
 * Creates (or promotes) a TPO administrator account.
 *
 *   npm run create:tpo -- tpo@college.edu "Training & Placement Office"
 *
 * With TPO_PASSWORD set, the account is created with that password.
 * Without it, Supabase emails a secure invite link so the TPO sets their own password.
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const [email, ...nameParts] = process.argv.slice(2);
const fullName = nameParts.join(" ") || "TPO Office";
const URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SITE = process.env.SITE_URL || "http://localhost:5173";

if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
  console.error('Usage: npm run create:tpo -- <email> "<Full Name>"');
  process.exit(1);
}
if (!URL || !SERVICE) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}
const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUser(e) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === e.toLowerCase());
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

let user = await findUser(email);
if (!user) {
  if (process.env.TPO_PASSWORD) {
    const { data, error } = await admin.auth.admin.createUser({ email, password: process.env.TPO_PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } });
    if (error) throw error;
    user = data.user;
    console.log("Created auth account with the password from TPO_PASSWORD.");
  } else {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${SITE}/activate`, data: { full_name: fullName } });
    if (error) throw error;
    user = data.user;
    console.log(`Invite email sent to ${email}. The link opens ${SITE}/activate to set a password.`);
  }
}

const { error } = await admin.from("users").upsert({ id: user.id, email: email.toLowerCase(), full_name: fullName, role_id: 1, is_active: true }, { onConflict: "id" });
if (error) {
  console.error("Could not create TPO profile:", error.message);
  process.exit(1);
}
console.log(`✅ ${email} is now a TPO administrator.`);

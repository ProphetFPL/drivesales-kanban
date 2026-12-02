#!/usr/bin/env node
/**
 * LOCAL DEVELOPMENT ONLY. Creates one test user per role (password sign-in)
 * and a sample board, so you can try the app on the local Supabase stack.
 *
 *   npx supabase start
 *   node --env-file=.env.local scripts/seed-dev.mjs
 *
 * Refuses to run against anything but localhost.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url)) {
  console.error("seed-dev only runs against a local Supabase stack (localhost).");
  process.exit(1);
}
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
const PASSWORD = "kanban-dev-password";

const users = [
  { email: "admin@drivesales.test", name: "Ana Admin", role: "workspace_admin" },
  { email: "boardadmin@drivesales.test", name: "Boris Boardadmin", role: "member" },
  { email: "viewer@drivesales.test", name: "Vera Viewer", role: "member" },
];

const ids = {};
for (const u of users) {
  const { data: found } = await admin.from("profiles").select("id").eq("email", u.email).maybeSingle();
  if (found) {
    ids[u.email] = found.id;
    continue;
  }
  const { data, error } = await admin.auth.admin.createUser({
    email: u.email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: u.name },
  });
  if (error) throw error;
  ids[u.email] = data.user.id;
  if (u.role === "workspace_admin") await admin.from("profiles").update({ role: "workspace_admin" }).eq("id", data.user.id);
}

// Act as the admin (through RLS) to create a sample board from a template.
const asAdmin = createClient(url, anonKey, { auth: { persistSession: false } });
const { error: signInError } = await asAdmin.auth.signInWithPassword({ email: users[0].email, password: PASSWORD });
if (signInError) throw signInError;

const { data: boards } = await asAdmin.from("boards").select("id").eq("name", "Survey Team");
if (!boards?.length) {
  const { data: template } = await asAdmin.from("board_templates").select("id").eq("name", "Extended workflow").maybeSingle();
  const { data: boardId, error } = await asAdmin.rpc("create_board", {
    p_name: "Survey Team",
    p_description: "Sample board created by seed-dev",
    p_template_id: template?.id ?? null,
    p_admin_ids: [ids["boardadmin@drivesales.test"]],
  });
  if (error) throw error;
  const { data: lists } = await asAdmin.from("lists").select("id, name").eq("board_id", boardId).order("position");
  const todo = lists.find((l) => l.name === "To Do") ?? lists[0];
  const titles = ["Survey north warehouse site", "Order replacement tripod", "Prepare equipment checklist"];
  for (const [i, title] of titles.entries()) {
    await asAdmin.from("cards").insert({ board_id: boardId, list_id: todo.id, title, position: `a${i}`, created_by: ids[users[0].email] });
  }
  console.log("✓ Sample board 'Survey Team' created");
}

console.log("\nTest accounts (password sign-in, local only):");
for (const u of users)
  console.log(
    `  ${u.email.padEnd(28)} ${PASSWORD}   (${u.role === "workspace_admin" ? "workspace admin" : u.email.startsWith("board") ? "board admin of Survey Team" : "viewer"})`,
  );

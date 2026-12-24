// ─── Make an existing login the platform admin ──────────────────────────────
// The platform admin works in every shop: a shop switcher in the sidebar and
// an "All shops" page (/admin). The flag lives in Supabase app_metadata, which
// only the server can write. The live deployment only (the demo never has one).
//
//   npx tsx scripts/shops/platform-admin.ts --username admin \
//     --out /path/outside/the/repo/admin-login.json [--reset-password] [--revoke]
//
// --reset-password sets a new random password (written to --out, never printed).
import fs from "node:fs";
import path from "node:path";
import { arg, flag, loadEnv, makePassword } from "./lib";

async function main() {
  loadEnv();
  const username = arg("username");
  const outPath = arg("out");
  const reset = flag("reset-password");
  const revoke = flag("revoke");
  if (!username) throw new Error("--username is required");
  if (reset && !outPath) throw new Error("--out <file> is required with --reset-password");
  if (outPath && path.resolve(outPath).startsWith(process.cwd() + path.sep)) {
    throw new Error("--out must be outside the app folder, so the password can never be committed");
  }

  const { supabaseAdmin } = await import("../../lib/supabase");
  const { loginEmail } = await import("../../lib/demoShop");
  const email = loginEmail(username);
  const { data, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const user = data.users.find((u) => u.email === email);
  if (!user) throw new Error(`No login "${username}"`);
  const meta = (user.app_metadata ?? {}) as Record<string, unknown>;
  if (meta.tenant !== "live") throw new Error(`"${username}" is not a live-shop login`);

  const app_metadata = { ...meta, platformAdmin: !revoke };
  const password = reset ? makePassword("Admin") : undefined;
  const { error: upErr } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
    app_metadata,
    ...(password ? { password } : {}),
  });
  if (upErr) throw upErr;
  console.log(`• ${username}: platform admin ${revoke ? "revoked" : "on"}${password ? ", password reset" : ""}`);

  if (password && outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(
      outPath,
      JSON.stringify({ username, email, password, platformAdmin: true, updatedAt: new Date().toISOString() }, null, 2),
      { mode: 0o600 },
    );
    console.log(`• password written to ${outPath}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("platform-admin failed:", e instanceof Error ? e.message : e);
    process.exit(1);
  });

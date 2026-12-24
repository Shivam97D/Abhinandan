// ─── Bring every shop schema up to date with prisma/schema.prisma ───────────
// `public` (the original shop) is migrated by `npx prisma migrate deploy`.
// The demo schema and every shop_<slug> schema are synced here, after that:
//
//   npx tsx scripts/shops/sync-schemas.ts            # show what would change
//   npx tsx scripts/shops/sync-schemas.ts --apply    # apply it (additive only)
//
// Destructive statements (DROP …) are never applied unless --allow-drop is given.
import { directPool, flag, loadEnv, shopSchemas, syncSchema } from "./lib";

async function main() {
  loadEnv();
  const apply = flag("apply");
  const allowDrop = flag("allow-drop");
  const pool = directPool();
  try {
    const schemas = await shopSchemas(pool);
    if (!schemas.length) console.log("No shop schemas besides public.");
    for (const schema of schemas) {
      const { sql, skipped } = await syncSchema(pool, schema, apply, { allowDrop });
      console.log(`\n=== ${schema}: ${sql ? (apply ? "updated" : "changes pending") : "up to date"}`);
      if (sql && !apply) console.log(sql);
      for (const st of skipped) console.log(`   (kept — not dropped) ${st.split("\n")[0]}`);
    }
    if (!apply) console.log("\nDry run. Re-run with --apply to write these changes.");
  } finally {
    await pool.end().catch(() => {});
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("sync-schemas failed:", e instanceof Error ? e.message : e);
    process.exit(1);
  });

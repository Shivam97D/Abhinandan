-- Multi-shop registry. Each shop keeps its own copy of the app's tables in its
-- own Postgres schema (the original shop stays in `public`), so no query can
-- ever mix two shops' data. This table maps a shop's URL slug to its schema.
-- It lives in a separate `platform` schema so it is never copied into a shop.
CREATE SCHEMA IF NOT EXISTS "platform";

CREATE TABLE IF NOT EXISTS "platform"."Shop" (
    "slug"       TEXT NOT NULL,
    "name"       TEXT NOT NULL,
    "localName"  TEXT,
    "tagline"    TEXT,
    "schemaName" TEXT NOT NULL,
    "active"     BOOLEAN NOT NULL DEFAULT true,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Shop_pkey" PRIMARY KEY ("slug"),
    CONSTRAINT "Shop_slug_format" CHECK ("slug" ~ '^[a-z0-9][a-z0-9-]{1,30}$'),
    CONSTRAINT "Shop_schema_format" CHECK ("schemaName" ~ '^(public|shop_[a-z0-9_]{2,40})$')
);
CREATE UNIQUE INDEX IF NOT EXISTS "Shop_schemaName_key" ON "platform"."Shop"("schemaName");
ALTER TABLE "platform"."Shop" ENABLE ROW LEVEL SECURITY;

-- The original shop: keeps its tables in `public` and its URLs without ?shop=.
INSERT INTO "platform"."Shop" ("slug", "name", "localName", "tagline", "schemaName")
VALUES ('nyahari', 'Nyahari Snacks Centre', 'न्याहारी', 'Snacks Centre', 'public')
ON CONFLICT ("slug") DO NOTHING;

-- Lock every table to the server. Supabase's Data API (PostgREST) exposes the
-- `public` schema to anyone holding the anon key, which ships in the browser
-- bundle. The app never reads tables through that API: all data goes through
-- Prisma as the table owner, which RLS does not restrict. With RLS on and no
-- policies, the anon/authenticated API roles see nothing and can write nothing.
ALTER TABLE "User"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuItem"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Token"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Order"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderItem"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Payment"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TeaQuickEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShopSettings"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

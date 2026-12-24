import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/utils/supabase/server";
import { supabaseAdmin } from "@/lib/supabase";
import { IS_DEMO_SHOP, authRole, authShop, belongsToThisShop, isPlatformAdmin } from "@/lib/demoShop";
import { getShop } from "@/lib/shops";
import { runInShop } from "@/lib/shopContext";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // The demo's logins are shared by every visitor on purpose — no single-session lock there.
  if (IS_DEMO_SHOP) return NextResponse.json({ success: true, sessionToken: null });
  try {
    // Prefer the Bearer access token the client just received from sign-in —
    // this avoids depending on the login cookie being propagated to the server
    // yet (the race that caused false logouts on a second device). Fall back to
    // the cookie-based session for any other caller.
    const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
    let authUser = null;
    if (bearer) {
      const { data } = await supabaseAdmin.auth.getUser(bearer);
      authUser = data.user;
    }
    if (!authUser) {
      const supabase = createClient();
      authUser = (await supabase.auth.getUser()).data.user;
    }

    if (!authUser || !belongsToThisShop(authUser)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const role = authRole(authUser) ?? "pending";

    // One active login at a time for the POS / server account only, so the same
    // POS credential can't run two shops at once. Owner & manager are supervisory
    // and may use multiple devices freely (no lockout when switching phone/laptop).
    const ENFORCED_ROLES = ["snacks_staff"];
    const isExempt = authUser.email === "admin@abhinandan.in" || isPlatformAdmin(authUser);
    // This runs right after sign-in, before a session cookie exists, so the shop
    // comes from the account itself (its profile row lives in that shop's schema).
    const shop = await getShop(authShop(authUser));
    if (!shop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

    let sessionToken: string | null = null;

    if (!isExempt && ENFORCED_ROLES.includes(role)) {
      // Generate a new random session token — this rotates the DB token, which
      // instantly invalidates any other device still holding the old one.
      sessionToken = Math.random().toString(36).substring(2) + Date.now().toString(36);

      // updateMany (not update) so it never throws if the row is missing.
      await runInShop(shop, () =>
        prisma.user.updateMany({
          where: { supabaseId: authUser.id },
          data: { sessionToken },
        }),
      );

      // Notify any other open device for this account to log out immediately.
      await supabaseAdmin
        .channel(`session-${authUser.id}`)
        .send({ type: "broadcast", event: "revoked", payload: { sessionToken } })
        .catch(() => {});
    }

    return NextResponse.json({ success: true, sessionToken });
  } catch (e) {
    console.error("[POST /api/auth/session]", e);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

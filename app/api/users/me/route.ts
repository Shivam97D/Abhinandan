import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/utils/supabase/server";
import { authRole, belongsToThisShop } from "@/lib/demoShop";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = createClient();
    // getSession() reads the token locally (no network refresh / rotation), so
    // the guard's frequent polling can't race the middleware's token refresh.
    // This is only a profile lookup for the session guard — middleware remains
    // the real auth boundary for protected routes.
    const { data: { session } } = await supabase.auth.getSession();
    const sessionUser = session?.user ?? null;
    // An account from the other shop (demo vs live) is treated as signed out here.
    const authUser = belongsToThisShop(sessionUser) ? sessionUser : null;

    if (!authUser) {
      return NextResponse.json({ user: null });
    }

    const user = await prisma.user.findFirst({
      where: { supabaseId: authUser.id },
      select: { id: true, name: true, role: true, section: true, phone: true, supabaseId: true, sessionToken: true },
    });

    if (!user) {
      // Fallback: return auth user metadata
      return NextResponse.json({
        user: {
          id: authUser.id,
          name: authUser.user_metadata?.name ?? authUser.email?.split("@")[0] ?? "Staff",
          role: authRole(authUser) ?? "pending",
          section: null,
          phone: null,
          supabaseId: authUser.id,
        },
      });
    }

    // Single-device enforcement is done on the client: it compares the token it
    // stored at login (localStorage) against `user.sessionToken` below. The server
    // just reports the current DB token — it never force-logs-out here, so a
    // missing/transient cookie can no longer cause a false logout.
    return NextResponse.json({ user });
  } catch (e) {
    console.error("[GET /api/users/me]", e);
    return NextResponse.json({ user: null });
  }
}

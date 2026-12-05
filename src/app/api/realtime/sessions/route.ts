import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/admin-auth";
import { getNeonRealtimeEnv } from "@/lib/neon-env";
import { getRealtimeServer, liveSessionsRealtimeQuery } from "@/lib/neon-realtime";

export async function POST() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rtEnv = getNeonRealtimeEnv();
  const realtime = getRealtimeServer();
  if (!rtEnv || !realtime) {
    return NextResponse.json(
      { error: "Neon Realtime is not configured" },
      { status: 503 }
    );
  }

  const sealed = await realtime.seal({
    query: liveSessionsRealtimeQuery(),
  });

  return NextResponse.json({
    url: rtEnv.url,
    sealed,
  });
}


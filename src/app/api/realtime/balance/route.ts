import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getNeonRealtimeEnv } from "@/lib/neon-env";
import { getRealtimeServer, userBalanceRealtimeQuery } from "@/lib/neon-realtime";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
    query: userBalanceRealtimeQuery(session.user.id),
  });

  return NextResponse.json({
    url: rtEnv.url,
    sealed,
  });
}


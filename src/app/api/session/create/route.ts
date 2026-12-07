import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getBalanceHundredths } from "@/lib/ledger";
import { createRealtimeSession, endRealtimeSession } from "@/lib/vidu";
import { createRoomForSession } from "@/lib/rooms";
import { getImageUrlForVidu } from "@/lib/r2";
import { endSessionInternal } from "@/lib/session/end-internal";
import { getAppOrigin } from "@/lib/utils";
import { randomUUID } from "crypto";
import { z } from "zod";

const bodySchema = z.object({
  identityId: z.string().cuid(),
  capSeconds: z.number().int().min(60).max(10800).optional(),
});

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { status: true },
  });
  if (!user || user.status === "SUSPENDED" || user.status === "CLOSED") {
    return NextResponse.json({ error: "Account suspended or closed" }, { status: 403 });
  }

  const balance = await getBalanceHundredths(userId);
  const wholeMinutesAvailable = Math.floor(balance / 100);
  if (wholeMinutesAvailable < 1) {
    return NextResponse.json(
      { error: "Insufficient credits. Buy minutes in Wallet to continue.", code: "CreditInsufficient" },
      { status: 402 }
    );
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const defaultCap = Number(process.env.DEFAULT_CAP_SECONDS ?? 3600);
  const requestedCap = parsed.data.capSeconds ?? defaultCap;
  const maxAffordableSeconds = wholeMinutesAvailable * 60;
  const capSeconds = Math.max(60, Math.min(requestedCap, maxAffordableSeconds));
  const { identityId } = parsed.data;

  // Clean up any stale un-acked session for this user older than 90s
  const staleForUser = await prisma.liveSession.findMany({
    where: {
      userId,
      state: { in: ["CREATED", "WS_OPEN", "READY"] },
      ackAt: null,
      startedAt: { lt: new Date(Date.now() - 90_000) },
    },
    select: { id: true },
  });
  for (const s of staleForUser) {
    await endSessionInternal({ sessionId: s.id, reason: "replaced_stale" }).catch(() => {});
  }

  // Prevent a user from holding multiple concurrent active sessions
  const existingUserActive = await prisma.liveSession.findFirst({
    where: {
      userId,
      state: { in: ["CREATED", "WS_OPEN", "READY", "LIVE"] },
    },
    select: { id: true },
  });
  if (existingUserActive) {
    return NextResponse.json(
      { error: "You already have an active session running. Hang up first." },
      { status: 409 }
    );
  }

  // Enforce global Vidu concurrency cap
  const maxConcurrent = Number(process.env.VIDU_MAX_CONCURRENT ?? 5);
  if (maxConcurrent > 0) {
    const activeCount = await prisma.liveSession.count({
      where: { state: { in: ["CREATED", "WS_OPEN", "READY", "LIVE"] } },
    });
    if (activeCount >= maxConcurrent) {
      return NextResponse.json(
        { error: "All live studio slots are currently busy. Please retry in a moment.", code: "429" },
        { status: 429 }
      );
    }
  }

  const identity = await prisma.identity.findFirst({
    where: { id: identityId, userId },
  });
  if (!identity) {
    return NextResponse.json({ error: "Identity not found" }, { status: 404 });
  }
  if (!identity.faceDetected) {
    return NextResponse.json(
      { error: "Identity failed face validation" },
      { status: 400 }
    );
  }

  const imageUrl = await getImageUrlForVidu(identity.sourceKey, 900);
  if (
    imageUrl.startsWith("http://localhost") ||
    imageUrl.startsWith("http://127.0.0.1")
  ) {
    return NextResponse.json(
      {
        error:
          "Portrait is stored locally only and not reachable by Vidu. Configure Neon Object Storage (AWS_* env vars) and re-upload this identity.",
      },
      { status: 502 }
    );
  }
  try {
    const probe = await fetch(imageUrl, {
      method: "GET",
      headers: { Range: "bytes=0-15" },
      signal: AbortSignal.timeout(8000),
    });
    await probe.body?.cancel();
    if (!probe.ok && probe.status !== 206) {
      return NextResponse.json(
        {
          error: `Identity portrait is unreachable from storage (${probe.status}). Re-upload this identity and retry.`,
        },
        { status: 502 }
      );
    }
  } catch (probeErr: any) {
    // Do not block Vidu session creation on slow local network timeouts; Vidu fetches imageUrl directly from cloud.
    console.warn("Portrait probe skipped:", probeErr?.message ?? probeErr);
  }
  const connId = randomUUID();

  let createdLiveId: string | null = null;
  try {
    const vidu = await createRealtimeSession({
      imageUrl,
      editingType: identity.defaultEditing ?? "subject_replacement",
    });
    createdLiveId = vidu.liveId;

    const liveSession = await prisma.liveSession.create({
      data: {
        userId,
        identityId,
        liveId: vidu.liveId,
        connId,
        renderUid: vidu.render_uid,
        clientSecret: vidu.client_secret,
        rtcToken: vidu.rtc?.token ?? null,
        rtcUserId: vidu.rtc?.user_id ?? null,
        state: "CREATED",
        editingType: identity.defaultEditing ?? "subject_replacement",
        capSeconds,
        startedAt: new Date(),
        lastHeartbeat: new Date(),
      },
    });

    const { token: guestToken } = await createRoomForSession({
      sessionId: liveSession.id,
      capSeconds,
    });

    const origin = getAppOrigin(req);
    const guestUrl = `${origin}/${guestToken}`;

    const host = (process.env.VIDU_API_BASE ?? "https://api.vidu.com").replace(
      /^https?/,
      "wss"
    );
    const wsUrl = `${host}/live/ws/live/connect?live_id=${encodeURIComponent(
      vidu.liveId
    )}&conn_id=${encodeURIComponent(connId)}&client_secret=${encodeURIComponent(
      vidu.client_secret
    )}`;

    return NextResponse.json({
      sessionId: liveSession.id,
      liveId: vidu.liveId,
      connId,
      clientSecret: vidu.client_secret,
      wsUrl,
      rtc: vidu.rtc,
      renderUid: vidu.render_uid,
      capSeconds,
      guestUrl,
      guestToken,
    });
  } catch (err: any) {
    if (createdLiveId) {
      await endRealtimeSession(createdLiveId).catch(() => {});
    }
    console.error("Session create failed", err);
    return NextResponse.json(
      { error: err.message ?? "Failed to create session" },
      { status: 502 }
    );
  }
}

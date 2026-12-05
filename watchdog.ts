import { randomUUID } from "node:crypto";
import { attachDatabasePool } from "@neon/functions";
import { parseTriggerDelivery } from "@neon/functions/triggers";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});
attachDatabasePool(pool);

function sellCentsPerMin(): number {
  const override = Number(process.env.CREDIT_PRICE_CENTS ?? 0);
  if (override > 0) return override;
  const cost = Number(process.env.VIDU_COST_CENTS_PER_MIN ?? 30);
  const markup = Number(process.env.PRICE_MARKUP ?? 0.5);
  return Math.ceil(cost * (1 + markup));
}

async function endViduSession(liveId: string): Promise<void> {
  const apiKey = process.env.VIDU_API_KEY;
  if (!apiKey || apiKey === "vda_xxxxxxxx") return;
  const base = process.env.VIDU_API_BASE ?? "https://api.vidu.com";
  const token = apiKey.startsWith("Token ") ? apiKey.slice(6) : apiKey;
  await fetch(`${base}/live/s_editing/realtime/${encodeURIComponent(liveId)}/end`, {
    method: "POST",
    headers: { Authorization: `Token ${token}` },
  }).catch((err) => console.error("Vidu end error", liveId, err));
}

async function runWatchdog() {
  const now = new Date();
  const nowMs = now.getTime();
  const heartbeatCutoff = new Date(nowMs - 45_000);
  const rateCents = sellCentsPerMin();

  const { rows: candidates } = await pool.query<{
    id: string;
    userId: string;
    liveId: string | null;
    ackAt: Date | null;
    startedAt: Date | null;
    lastHeartbeat: Date | null;
    capSeconds: number;
  }>(
    `SELECT id, "userId", "liveId", "ackAt", "startedAt", "lastHeartbeat", "capSeconds"
     FROM "LiveSession"
     WHERE state IN ('CREATED', 'WS_OPEN', 'READY', 'LIVE')
       AND ("lastHeartbeat" IS NULL OR "lastHeartbeat" < $1 OR "ackAt" IS NOT NULL OR "startedAt" IS NOT NULL)
     LIMIT 50`,
    [heartbeatCutoff]
  );

  const ended: { id: string; reason: string }[] = [];

  for (const s of candidates) {
    let reason: string | null = null;
    if (!s.lastHeartbeat || new Date(s.lastHeartbeat) < heartbeatCutoff) {
      reason = "watchdog_heartbeat";
    }
    if (s.ackAt) {
      const elapsed = (nowMs - new Date(s.ackAt).getTime()) / 1000;
      if (elapsed > s.capSeconds) reason = "watchdog_cap";
    }
    if (!s.ackAt && s.startedAt && nowMs - new Date(s.startedAt).getTime() > 180_000) {
      reason = "watchdog_stuck_created";
    }
    if (!reason) continue;

    const rawElapsed = s.ackAt
      ? Math.max(0, Math.floor((nowMs - new Date(s.ackAt).getTime()) / 1000))
      : 0;
    const billedSeconds = Math.min(rawElapsed, s.capSeconds);
    const minutes = Math.max(0, Math.ceil(billedSeconds / 60));
    const costCents = minutes * rateCents;

    const client = await pool.connect();
    let claimed = false;
    try {
      await client.query("BEGIN");
      const res = await client.query(
        `UPDATE "LiveSession"
         SET state = 'ENDED',
             "endedAt" = $2,
             "billedSeconds" = $3,
             "costCents" = $4,
             "errorCode" = $5,
             "updatedAt" = $2
         WHERE id = $1
           AND state IN ('CREATED', 'WS_OPEN', 'READY', 'LIVE', 'ENDING')
         RETURNING id`,
        [s.id, now, billedSeconds, costCents, reason]
      );
      if ((res.rowCount ?? 0) === 1) {
        claimed = true;
        await client.query(
          `UPDATE "Room"
           SET "revokedAt" = $2
           WHERE "sessionId" = $1 AND "revokedAt" IS NULL`,
          [s.id, now]
        );

        if (billedSeconds > 0 && s.ackAt) {
          const debitHundredths = minutes * 100;
          await client.query(
            `INSERT INTO "LedgerEntry" (id, "userId", "sessionId", kind, credits, meta, "createdAt")
             VALUES ($1, $2, $3, 'CONSUME', $4, $5::jsonb, $6)`,
            [
              randomUUID(),
              s.userId,
              s.id,
              -debitHundredths,
              JSON.stringify({ billedSeconds, minutes, costCents, source: "neon_watchdog" }),
              now,
            ]
          );
          await client.query(
            `INSERT INTO "Balance" ("userId", "creditsCached", "updatedAt")
             VALUES ($1, 0, $2)
             ON CONFLICT ("userId") DO UPDATE
             SET "creditsCached" = GREATEST(0, "Balance"."creditsCached" - $3),
                 "updatedAt" = $2`,
            [s.userId, now, debitHundredths]
          );
        }
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      console.error("Watchdog DB error for session", s.id, err);
    } finally {
      client.release();
    }

    if (claimed) {
      if (s.liveId) {
        await endViduSession(s.liveId);
      }
      ended.push({ id: s.id, reason });
    }
  }

  return { checked: candidates.length, ended };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      await pool.query("SELECT 1");
      return Response.json({ ok: true, service: "neon-watchdog" });
    }

    const parsed = await parseTriggerDelivery(request);
    if (!parsed.ok) {
      const status = parsed.error === "invalid_body" ? 400 : 401;
      return Response.json({ ok: false, error: parsed.error }, { status });
    }

    if (parsed.invocation.type !== "schedule") {
      return Response.json({ ok: false, error: "Expected schedule trigger" }, { status: 400 });
    }

    const summary = await runWatchdog();
    return Response.json({
      ok: true,
      invocationId: parsed.invocation.invocationId,
      scheduledAt: parsed.invocation.data.scheduledAt,
      ...summary,
    });
  },
};

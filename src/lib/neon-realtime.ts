import { createRealtime, rawSql } from "@neon/realtime/server";
import { getDbNameFromUrl, getNeonRealtimeEnv } from "./neon-env";

export type LiveSessionRealtimeRow = {
  id: string;
  userId: string;
  identityId: string;
  state: string;
  capSeconds: number;
  startedAt: string | null;
  ackAt: string | null;
  lastHeartbeat: string | null;
};

export type BalanceRealtimeRow = {
  userId: string;
  creditsCached: number;
  updatedAt: string;
};

export function getRealtimeServer() {
  const rtEnv = getNeonRealtimeEnv();
  if (!rtEnv) return null;

  return createRealtime({
    secret: rtEnv.secret,
    db: getDbNameFromUrl(),
    url: rtEnv.url,
  });
}

export function liveSessionsRealtimeQuery() {
  return rawSql<LiveSessionRealtimeRow>(
    `SELECT id, "userId", "identityId", state::text AS state, "capSeconds", "startedAt", "ackAt", "lastHeartbeat"
     FROM "LiveSession"
     WHERE state IN ('CREATED', 'WS_OPEN', 'READY', 'LIVE')
     ORDER BY "startedAt" DESC
     LIMIT 100`
  );
}

export function userBalanceRealtimeQuery(userId: string) {
  return rawSql<BalanceRealtimeRow>(
    `SELECT "userId", "creditsCached", "updatedAt"
     FROM "Balance"
     WHERE "userId" = $1`,
    [userId]
  );
}


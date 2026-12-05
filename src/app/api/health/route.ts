import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getNeonAuthEnv,
  getNeonHelloFunctionUrl,
  getNeonRealtimeEnv,
  getNeonStorageEnv,
} from "@/lib/neon-env";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      ok: true,
      db: "connected",
      neon: {
        branch: process.env.NEON_BRANCH ?? null,
        branchId: process.env.NEON_BRANCH_ID ?? null,
        auth: Boolean(getNeonAuthEnv()),
        objectStorage: Boolean(getNeonStorageEnv()),
        realtime: Boolean(getNeonRealtimeEnv()),
        helloFunctionUrl: getNeonHelloFunctionUrl(),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, db: "error", error: err?.message ?? "Database unreachable" },
      { status: 503 }
    );
  }
}

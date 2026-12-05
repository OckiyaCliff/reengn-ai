import { NextRequest, NextResponse } from "next/server";
import { checkNeonAuthStatus, verifyNeonAuthToken } from "@/lib/neon-auth";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const bearer = authHeader?.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length)
    : null;

  const [status, verifiedUser] = await Promise.all([
    checkNeonAuthStatus(),
    bearer ? verifyNeonAuthToken(bearer) : Promise.resolve(null),
  ]);

  if (bearer && !verifiedUser) {
    return NextResponse.json(
      { ok: false, error: "Invalid Neon Auth bearer token", status },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: status.configured && status.jwksOk,
    status,
    user: verifiedUser,
  });
}


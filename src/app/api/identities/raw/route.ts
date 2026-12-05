import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { readLocalIdentity, verifyLocalRawKey } from "@/lib/r2";

/**
 * Serves local-fallback identity images so Vidu (when tunneled) or signed-in owner
 * can fetch image_url when R2 is not configured.
 * Requires either a valid short-lived HMAC signature or an authenticated owner session.
 */
export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key");
  if (!key || !key.startsWith("local:")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const exp = req.nextUrl.searchParams.get("exp");
  const sig = req.nextUrl.searchParams.get("sig");
  const validSig = verifyLocalRawKey(key, exp, sig);

  if (!validSig) {
    const session = await getServerSession(authOptions);
    const expectedPrefix = session?.user?.id
      ? `local:identities/${session.user.id}/`
      : null;
    if (!expectedPrefix || !key.startsWith(expectedPrefix)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const buf = await readLocalIdentity(key);
  if (!buf) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = key.split(".").pop()?.toLowerCase();
  const type =
    ext === "png"
      ? "image/png"
      : ext === "webp"
        ? "image/webp"
        : "image/jpeg";

  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, max-age=300",
    },
  });
}

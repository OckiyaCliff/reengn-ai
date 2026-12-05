import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { uploadIdentityImage } from "@/lib/r2";
import imageSize from "image-size";

const MAX_BYTES = 4 * 1024 * 1024;
const MIN_SIDE = 768;
const MAX_IDENTITIES_PER_USER = 25;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_TYPES = new Set(["jpg", "jpeg", "png", "webp"]);

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { status: true },
  });
  if (!user || user.status === "SUSPENDED" || user.status === "CLOSED") {
    return NextResponse.json({ error: "Account not active" }, { status: 403 });
  }

  const existingCount = await prisma.identity.count({
    where: { userId: session.user.id },
  });
  if (existingCount >= MAX_IDENTITIES_PER_USER) {
    return NextResponse.json(
      { error: `Maximum of ${MAX_IDENTITIES_PER_USER} identities reached. Delete an unused one first.` },
      { status: 400 }
    );
  }

  const form = await req.formData();
  const file = form.get("file");
  const name = String(form.get("name") ?? "Identity").trim().slice(0, 64) || "Identity";
  const faceDetected = form.get("faceDetected") === "true";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file required" }, { status: 400 });
  }

  if (!ALLOWED.has(file.type)) {
    return NextResponse.json(
      { error: "Only JPEG, PNG, or WebP allowed" },
      { status: 400 }
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Max file size is 4 MB" }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());

  let width = 0;
  let height = 0;
  let detectedType = "";
  try {
    const dim = imageSize(buf);
    width = dim.width ?? 0;
    height = dim.height ?? 0;
    detectedType = (dim.type ?? "").toLowerCase();
  } catch {
    return NextResponse.json({ error: "Could not read image dimensions" }, { status: 400 });
  }

  if (!ALLOWED_TYPES.has(detectedType)) {
    return NextResponse.json({ error: "Invalid image format" }, { status: 400 });
  }

  const shortest = Math.min(width, height);
  if (shortest < MIN_SIDE) {
    return NextResponse.json(
      {
        error: `Image too small (${width}×${height}). Shortest side must be ≥ ${MIN_SIDE}px`,
      },
      { status: 400 }
    );
  }

  if (!faceDetected) {
    return NextResponse.json(
      {
        error:
          "No single face confirmed. Use a clear frontal photo with exactly one face.",
      },
      { status: 400 }
    );
  }

  const ext =
    detectedType === "png" ? "png" : detectedType === "webp" ? "webp" : "jpg";

  const { key } = await uploadIdentityImage({
    userId: session.user.id,
    body: buf,
    contentType: file.type,
    ext,
  });

  const identity = await prisma.identity.create({
    data: {
      userId: session.user.id,
      name,
      sourceKey: key,
      faceDetected: true,
      isDefault: existingCount === 0,
      defaultEditing: "subject_replacement",
    },
  });

  return NextResponse.json({
    id: identity.id,
    name: identity.name,
    isDefault: identity.isDefault,
    width,
    height,
  });
}

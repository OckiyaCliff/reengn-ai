import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * Verify current user is an active ADMIN directly against the database.
 */
export async function requireAdminUser() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true, status: true },
  });

  if (
    !user ||
    user.role !== "ADMIN" ||
    user.status === "SUSPENDED" ||
    user.status === "CLOSED"
  ) {
    return null;
  }

  return user;
}

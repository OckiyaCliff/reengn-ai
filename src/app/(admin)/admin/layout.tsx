import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/admin-auth";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdminUser();
  if (!admin) {
    redirect("/studio");
  }

  return (
    <div className="min-h-screen flex bg-[#060608] text-zinc-100">
      <aside className="w-56 border-r border-white/[0.08] bg-[#09090c] p-4 flex flex-col gap-1.5">
        <div className="flex items-center gap-2 px-2 mb-5">
          <span className="h-6 w-6 rounded-lg bg-white text-black flex items-center justify-center text-xs font-bold">
            r
          </span>
          <span className="font-semibold text-sm">Admin Console</span>
        </div>
        <Link
          href="/admin"
          className="rounded-xl px-3 py-2 text-sm text-zinc-400 hover:bg-white/[0.06] hover:text-white tactile"
        >
          Live board
        </Link>
        <Link
          href="/admin/users"
          className="rounded-xl px-3 py-2 text-sm text-zinc-400 hover:bg-white/[0.06] hover:text-white tactile"
        >
          Users
        </Link>
        <Link
          href="/admin/margin"
          className="rounded-xl px-3 py-2 text-sm text-zinc-400 hover:bg-white/[0.06] hover:text-white tactile"
        >
          Margin
        </Link>
        <Link
          href="/studio"
          className="mt-auto rounded-xl px-3 py-2 text-xs text-zinc-500 hover:text-white hover:bg-white/[0.04] tactile"
        >
          ← Back to studio
        </Link>
      </aside>
      <main className="flex-1 p-6 sm:p-8">{children}</main>
    </div>
  );
}

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getBalanceHundredths } from "@/lib/ledger";
import { AppHeader } from "@/components/ui/app-header";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/login");
  }

  const hundredths = await getBalanceHundredths(session.user.id).catch(() => 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#060608] text-zinc-100">
      <AppHeader
        email={session.user.email ?? ""}
        isAdmin={(session.user as any).role === "ADMIN"}
        initialMinutes={hundredths / 100}
      />
      <main className="flex-1">{children}</main>
    </div>
  );
}

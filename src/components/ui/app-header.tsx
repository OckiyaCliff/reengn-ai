"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings, LogOut, Shield, Sparkles } from "lucide-react";

const NAV_ITEMS = [
  { href: "/studio", label: "Studio" },
  { href: "/identities", label: "Identities" },
  { href: "/wallet", label: "Wallet" },
];

export function AppHeader({
  email,
  isAdmin,
  initialMinutes,
}: {
  email: string;
  isAdmin: boolean;
  initialMinutes: number;
}) {
  const pathname = usePathname();
  const activeLabel =
    [...NAV_ITEMS, { href: "/settings", label: "Settings" }].find((i) =>
      pathname.startsWith(i.href)
    )?.label ?? "Studio";

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#060608]/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/studio"
            className="flex items-center gap-2 font-semibold tracking-tight text-white group"
          >
            <span className="h-7 w-7 rounded-lg bg-white text-black flex items-center justify-center text-xs font-bold tactile group-hover:scale-105">
              r
            </span>
            <span className="text-[15px]">reengn</span>
          </Link>
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-zinc-500 border-l border-white/10 pl-3 truncate">
            <span>{activeLabel}</span>
            <span className="text-zinc-700">·</span>
            <span className="truncate max-w-[160px]">{email}</span>
          </span>
        </div>

        {/* Center: Floating Segmented Pill Nav (Solar reference style) */}
        <nav className="flex items-center p-1 rounded-full bg-white/[0.04] border border-white/[0.08] shadow-inner">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-medium tactile ${
                  active
                    ? "bg-white/[0.13] text-white shadow-[0_1px_10px_rgba(0,0,0,0.4)]"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          {isAdmin && (
            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-full text-xs sm:text-[13px] font-medium text-emerald-400 hover:text-emerald-300 flex items-center gap-1 tactile"
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}
        </nav>

        {/* Right: Balance Pill + Squircle Action Buttons */}
        <div className="flex items-center gap-2">
          <Link
            href="/wallet"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] hover:border-white/20 text-xs tabular-nums tactile"
            title="Wallet balance"
          >
            <Sparkles className="w-3 h-3 text-[#e85d24]" />
            <span className="font-mono font-medium text-zinc-100">
              {initialMinutes.toFixed(2)}
            </span>
            <span className="text-zinc-500">min</span>
          </Link>

          <Link
            href="/settings"
            aria-label="Settings"
            className={`h-9 w-9 rounded-xl border flex items-center justify-center tactile ${
              pathname.startsWith("/settings")
                ? "bg-white/[0.12] border-white/20 text-white"
                : "bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20"
            }`}
          >
            <Settings className="w-4 h-4" />
          </Link>

          <form action="/api/auth/signout" method="POST">
            <button
              type="submit"
              aria-label="Sign out"
              title="Sign out"
              className="h-9 w-9 rounded-xl bg-white/[0.03] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20 flex items-center justify-center tactile cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

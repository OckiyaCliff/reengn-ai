"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, RefreshCw, Sparkles } from "lucide-react";
import { DEFAULT_PACKS } from "@/lib/payments/types";
import { ArcGauge, CornerArrow, SignalTickMeter } from "@/components/ui/telemetry";

type LedgerRow = {
  id: string;
  kind: string;
  credits: number;
  createdAt: string;
};

type WalletState = {
  minutes: number;
  sellCentsPerMin: number;
  activeProvider: string;
  configuredProviders: Record<string, boolean>;
  ledger: LedgerRow[];
};

export default function WalletPage() {
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [loadingPack, setLoadingPack] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState<string | null>(null);
  const [currency, setCurrency] = useState<"usd" | "ngn">("usd");

  const load = useCallback(async () => {
    const res = await fetch("/api/wallet");
    if (res.ok) {
      setWallet(await res.json());
    }
  }, []);

  useEffect(() => {
    load();
    const params = new URLSearchParams(window.location.search);
    if (params.get("success") === "1") {
      setBanner("Payment received. Credits appear once the webhook confirms.");
    } else if (params.get("cancelled") === "1") {
      setBanner("Checkout cancelled.");
    }
  }, [load]);

  const packs = DEFAULT_PACKS.filter((p) => p.currency === currency);

  async function buy(packId: string) {
    setLoadingPack(packId);
    setError("");
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Checkout failed");
      window.location.href = data.checkoutUrl;
    } catch (err: any) {
      setError(err.message ?? "Something went wrong");
      setLoadingPack(null);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-enter">
      {/* Balance Hero */}
      <div className="relative rounded-[28px] border border-white/[0.085] bg-[#09090c] p-6 sm:p-8 overflow-hidden dot-grid">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/3 w-80 h-48 rounded-full blur-[110px] opacity-40 animate-aura"
          style={{
            background:
              "radial-gradient(circle, rgba(232,93,36,0.4) 0%, rgba(16,185,129,0.28) 70%, transparent 100%)",
          }}
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
              <Sparkles className="w-3.5 h-3.5 text-[#e85d24]" />
              <span>Prepaid Studio Balance</span>
            </div>
            <div className="text-4xl sm:text-5xl font-mono font-semibold tabular-nums text-white">
              {wallet ? `${wallet.minutes.toFixed(2)} min` : "—"}
            </div>
            <p className="text-xs text-zinc-400">
              Rate:{" "}
              {wallet
                ? `$${(wallet.sellCentsPerMin / 100).toFixed(2)}/min`
                : "$0.45/min"}{" "}
              · Provider:{" "}
              <span className="text-zinc-200 capitalize">
                {wallet?.activeProvider ?? "stripe"}
              </span>
              {wallet && !wallet.configuredProviders[wallet.activeProvider] && (
                <span className="text-amber-400 ml-2">(API key not set yet)</span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="bento-light rounded-2xl px-5 py-3">
              <ArcGauge
                percent={wallet ? Math.min(100, wallet.minutes * 2) : 0}
                color="#e85d24"
                value={wallet ? `${Math.floor(wallet.minutes)}m` : "0m"}
                label="Whole minutes"
              />
            </div>
            <button
              type="button"
              onClick={load}
              aria-label="Refresh wallet"
              className="h-10 w-10 rounded-xl glass-panel flex items-center justify-center text-zinc-300 hover:text-white tactile cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {banner && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {banner}
        </div>
      )}

      {/* Pack Purchase Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Top up minutes</h2>
          <div className="flex p-1 rounded-full bg-white/[0.04] border border-white/10">
            {(["usd", "ngn"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCurrency(c)}
                className={`px-3.5 py-1 rounded-full text-xs font-medium uppercase tactile cursor-pointer ${
                  currency === c
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {packs.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => buy(p.id)}
              disabled={!!loadingPack}
              className="bento-light rounded-3xl p-5 text-left flex flex-col justify-between group disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center justify-between w-full text-xs text-zinc-500">
                <span className="font-mono">{p.minutes} MIN</span>
                <CornerArrow className="text-zinc-700" />
              </div>

              <div className="my-4">
                <div className="text-3xl font-semibold tabular-nums">
                  {p.currency === "usd"
                    ? `$${(p.priceCents / 100).toFixed(2)}`
                    : `₦${(p.priceCents / 100).toLocaleString()}`}
                </div>
                <div className="text-xs text-zinc-500 mt-1">
                  ~{(p.priceCents / 100 / p.minutes).toFixed(2)} / min
                </div>
              </div>

              <div className="flex items-center justify-between w-full pt-2 border-t border-black/10 text-xs font-semibold">
                <span>{loadingPack === p.id ? "Redirecting…" : "Buy pack"}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-300 bg-red-950/40 border border-red-900/50 rounded-xl px-4 py-2.5">
            {error}
          </p>
        )}
      </div>

      {/* Ledger Table */}
      {wallet && wallet.ledger.length > 0 && (
        <div className="bento-dark rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Ledger history</h2>
            <SignalTickMeter bars={12} accentColor="#10b981" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-zinc-500 text-xs border-b border-white/10">
                <tr>
                  <th className="text-left py-2.5 font-medium">Event</th>
                  <th className="text-right py-2.5 font-medium">Minutes</th>
                  <th className="text-right py-2.5 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {wallet.ledger.map((row) => (
                  <tr key={row.id} className="border-t border-white/[0.06]">
                    <td className="py-2.5 text-xs font-mono text-zinc-300">
                      {row.kind}
                    </td>
                    <td
                      className={`py-2.5 text-right font-mono tabular-nums ${
                        row.credits >= 0 ? "text-emerald-400" : "text-zinc-300"
                      }`}
                    >
                      {row.credits >= 0 ? "+" : ""}
                      {(row.credits / 100).toFixed(2)}
                    </td>
                    <td className="py-2.5 text-right text-xs text-zinc-500">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

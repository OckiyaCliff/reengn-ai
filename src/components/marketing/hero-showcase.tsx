"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Play, Radio, ShieldCheck, Sparkles } from "lucide-react";
import { ArcGauge, CornerArrow, MiniSparkline, SignalTickMeter } from "@/components/ui/telemetry";

export function HeroShowcase() {
  const [minutes, setMinutes] = useState(30);
  const [mode, setMode] = useState<"studio" | "guest" | "obs">("studio");
  const estimatedDollars = (minutes * 0.45).toFixed(2);

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-20 space-y-6">
      {/* Upper Dark Atmospheric Stage (Solar + Veri inspired) */}
      <div className="relative rounded-[28px] border border-white/[0.09] bg-[#09090c] overflow-hidden p-6 sm:p-10 dot-grid animate-enter">
        {/* Ambient radial auras */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[540px] h-[300px] rounded-full blur-[110px] opacity-55 animate-aura"
          style={{
            background:
              "radial-gradient(circle, rgba(232,93,36,0.34) 0%, rgba(16,185,129,0.22) 48%, rgba(99,102,241,0.16) 100%)",
          }}
        />

        <div className="relative z-10 grid gap-10 lg:grid-cols-12 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-7 text-left space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/[0.05] border border-white/10 px-3.5 py-1.5 text-xs text-zinc-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Realtime Vidu S2 Engine · Conn-Ack Billing</span>
            </div>

            <h1 className="text-4xl sm:text-6xl font-semibold tracking-[-0.03em] leading-[1.04] text-white">
              Take live video calls
              <span className="block text-zinc-400">as any identity.</span>
            </h1>

            <p className="text-base sm:text-lg text-zinc-400 max-w-xl leading-relaxed">
              Upload a reference face, join your browser studio, and send guests a
              single encrypted link. No GPU setup, no OBS hacks—billed strictly
              from live connection ack.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/signup"
                className="group inline-flex items-center gap-3 rounded-full bg-white text-black pl-5 pr-2 py-2 text-sm font-semibold tactile hover:bg-zinc-200"
              >
                <span>Create studio account</span>
                <span className="h-7 w-7 rounded-full bg-black text-white flex items-center justify-center transition-transform group-hover:translate-x-0.5">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>

              <Link
                href="#how"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-5 py-2.5 text-sm text-zinc-200 hover:bg-white/[0.08] tactile"
              >
                <Play className="w-3.5 h-3.5 text-[#e85d24]" />
                <span>How it works</span>
              </Link>
            </div>
          </div>

          {/* Right Interactive Floating Telemetry Stage */}
          <div className="lg:col-span-5">
            <div className="glass-panel rounded-3xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                  </span>
                  <span className="text-xs font-medium text-zinc-200">
                    Studio Telemetry
                  </span>
                </div>
                <div className="flex p-0.5 rounded-full bg-black/50 border border-white/10 text-[11px]">
                  {(["studio", "guest", "obs"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setMode(tab)}
                      className={`px-2.5 py-1 rounded-full capitalize tactile cursor-pointer ${
                        mode === tab
                          ? "bg-white/15 text-white"
                          : "text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Veri-inspired radial center ring */}
              <div className="relative rounded-2xl bg-black/60 border border-white/[0.07] p-5 flex items-center justify-between overflow-hidden">
                <div
                  className="pointer-events-none absolute -right-10 -bottom-10 w-40 h-40 rounded-full blur-3xl opacity-50"
                  style={{
                    background:
                      mode === "studio"
                        ? "#10b981"
                        : mode === "guest"
                          ? "#e85d24"
                          : "#6366f1",
                  }}
                />
                <div className="space-y-1 relative z-10">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500">
                    {mode === "studio"
                      ? "Operator Feed"
                      : mode === "guest"
                        ? "Guest Room"
                        : "Virtual Cam"}
                  </div>
                  <div className="text-2xl font-mono font-semibold tabular-nums text-white">
                    {mode === "studio"
                      ? "30 fps"
                      : mode === "guest"
                        ? "1-Click"
                        : "1280×720"}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {mode === "studio"
                      ? "AliRTC + Vidu S2 active"
                      : mode === "guest"
                        ? "No account required"
                        : "captureStream() ready"}
                  </div>
                </div>
                <MiniSparkline
                  color={
                    mode === "studio"
                      ? "#10b981"
                      : mode === "guest"
                        ? "#e85d24"
                        : "#818cf8"
                  }
                />
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
                <span>Signal Stability</span>
                <SignalTickMeter active bars={14} accentColor="#e85d24" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lower High-Contrast Bento Grid (Solar reference crisp off-white cards) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Transparent Rate */}
        <div className="bento-light rounded-3xl p-5 flex flex-col justify-between group">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Metered Rate</span>
            <CornerArrow className="text-zinc-700" />
          </div>
          <div className="my-4">
            <div className="text-4xl font-semibold tracking-tight tabular-nums">
              $0.45
              <span className="text-base font-normal text-zinc-500">/min</span>
            </div>
            <div className="mt-3 space-y-1.5 text-xs text-zinc-600">
              <div className="flex justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#e85d24]" />
                  Starts on ack
                </span>
                <span className="font-mono">0s idle fee</span>
              </div>
              <div className="flex justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                  Hard balance cap
                </span>
                <span className="font-mono">Auto-stop</span>
              </div>
            </div>
          </div>
          <SignalTickMeter bars={16} accentColor="#e85d24" />
        </div>

        {/* Card 2: Interactive Cost Estimator */}
        <div className="bento-light rounded-3xl p-5 flex flex-col justify-between group">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Call Estimator</span>
            <Sparkles className="w-3.5 h-3.5 text-[#e85d24]" />
          </div>
          <div className="my-3">
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-semibold tabular-nums">
                ${estimatedDollars}
              </span>
              <span className="text-xs font-mono text-zinc-500">
                {minutes} min
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={120}
              step={5}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              aria-label="Estimate call duration in minutes"
              className="w-full mt-4 accent-[#e85d24] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-zinc-400 mt-1">
              <span>5m</span>
              <span>60m</span>
              <span>120m</span>
            </div>
          </div>
          <div className="text-xs text-zinc-600">
            Slide to preview exact session spend
          </div>
        </div>

        {/* Card 3: Prepaid Packs Gauge */}
        <div className="bento-light rounded-3xl p-5 flex flex-col justify-between group">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Prepaid Packs</span>
            <CornerArrow className="text-zinc-700" />
          </div>
          <ArcGauge
            percent={80}
            color="#e85d24"
            value="30m"
            label="Starter pack ($40.50)"
          />
          <div className="text-xs text-zinc-600 text-center">
            Top up anytime · no subscription
          </div>
        </div>

        {/* Card 4: Security & Watchdog */}
        <div className="bento-light rounded-3xl p-5 flex flex-col justify-between group">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Protection</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="my-3 space-y-2.5">
            <div className="text-2xl font-semibold tracking-tight">
              Zero Runaway
            </div>
            <ul className="space-y-1.5 text-xs text-zinc-600">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                15s heartbeat + watchdog
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Atomic double-entry ledger
              </li>
              <li className="flex items-center gap-2">
                <Radio className="w-3.5 h-3.5 text-[#e85d24]" />
                Encrypted guest links
              </li>
            </ul>
          </div>
          <Link
            href="/signup"
            className="inline-flex items-center justify-between text-xs font-semibold text-black pt-2 border-t border-black/10"
          >
            <span>Open Studio</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>

      {/* How It Works */}
      <section id="how" className="pt-8">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              step: "01",
              title: "Upload reference face",
              body: "Upload one clear frontal photo (768px+). Checked locally and stored privately in Neon Object Storage.",
              glow: "rgba(16,185,129,0.18)",
            },
            {
              step: "02",
              title: "Preflight & go live",
              body: "Verify camera/mic, confirm per-minute rate, and connect. Billing starts strictly at conn_init_ack.",
              glow: "rgba(232,93,36,0.18)",
            },
            {
              step: "03",
              title: "Invite or capture",
              body: "Share a one-click guest room link or capture the rendered stream via captureStream for OBS.",
              glow: "rgba(129,140,248,0.18)",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bento-dark relative rounded-3xl p-6 overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full blur-3xl"
                style={{ background: item.glow }}
              />
              <div className="text-xs font-mono text-[#e85d24] mb-3">
                STEP {item.step}
              </div>
              <h2 className="text-lg font-semibold text-white mb-1.5">
                {item.title}
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

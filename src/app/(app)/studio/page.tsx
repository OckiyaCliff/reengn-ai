"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Copy,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Sparkles,
  Video,
} from "lucide-react";
import { openControlSocket, type ControlConnection } from "@/lib/session/control";
import { joinViduRtc, type RtcSession } from "@/lib/session/rtc";
import {
  captureVideoElement,
  getDesktopBridge,
  startDesktopVirtualCam,
  stopStream,
  type CaptureResult,
} from "@/lib/virtual-camera";
import {
  ArcGauge,
  CornerArrow,
  MiniSparkline,
  SignalTickMeter,
} from "@/components/ui/telemetry";

type Identity = { id: string; name: string; isDefault: boolean };

type Phase =
  | "idle"
  | "preflight"
  | "creating"
  | "connecting"
  | "live"
  | "ending"
  | "ended"
  | "error";

const CENTS_PER_MIN = Number(process.env.NEXT_PUBLIC_CREDIT_PRICE_CENTS ?? 45);

export default function StudioPage() {
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const preflightStreamRef = useRef<MediaStream | null>(null);
  const controlRef = useRef<ControlConnection | null>(null);
  const rtcRef = useRef<RtcSession | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const meterRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ackAtRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const phaseRef = useRef<Phase>("idle");

  const [identities, setIdentities] = useState<Identity[]>([]);
  const [balanceMinutes, setBalanceMinutes] = useState<number | null>(null);
  const [identityId, setIdentityId] = useState("");
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [guestUrl, setGuestUrl] = useState("");
  const [copiedGuest, setCopiedGuest] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [capSeconds, setCapSeconds] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [capture, setCapture] = useState<CaptureResult | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [preflightOk, setPreflightOk] = useState(false);
  const [costAck, setCostAck] = useState(false);

  useEffect(() => {
    setIsDesktop(Boolean(getDesktopBridge()));
  }, []);

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const push = useCallback((line: string) => {
    setLog((l) => [`${new Date().toLocaleTimeString()} · ${line}`, ...l].slice(0, 20));
  }, []);

  const refreshMeta = useCallback(async () => {
    const [idRes, wRes] = await Promise.all([
      fetch("/api/identities").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/wallet").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (idRes?.identities) {
      const list: Identity[] = idRes.identities;
      setIdentities(list);
      const def = list.find((x) => x.isDefault) ?? list[0];
      if (def) setIdentityId((prev) => prev || def.id);
    }
    if (typeof wRes?.minutes === "number") {
      setBalanceMinutes(wRes.minutes);
    }
  }, []);

  useEffect(() => {
    refreshMeta();
  }, [refreshMeta]);

  const stopPreflightStream = useCallback(() => {
    if (preflightStreamRef.current) {
      preflightStreamRef.current.getTracks().forEach((t) => t.stop());
      preflightStreamRef.current = null;
    }
  }, []);

  const stopTimers = useCallback(() => {
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    if (meterRef.current) clearInterval(meterRef.current);
    heartbeatRef.current = null;
    meterRef.current = null;
  }, []);

  useEffect(() => {
    const onPageHide = () => {
      const sid = sessionIdRef.current;
      if (
        sid &&
        (phaseRef.current === "live" ||
          phaseRef.current === "connecting" ||
          phaseRef.current === "creating")
      ) {
        navigator.sendBeacon(
          "/api/session/end",
          JSON.stringify({ sessionId: sid, reason: "unload" })
        );
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      stopTimers();
      stopPreflightStream();
      controlRef.current?.close();
      rtcRef.current?.leave().catch(() => {});
    };
  }, [stopPreflightStream, stopTimers]);

  async function runPreflight() {
    setPhase("preflight");
    setError("");
    setPreflightOk(false);
    stopPreflightStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      preflightStreamRef.current = stream;
      if (localRef.current) {
        localRef.current.srcObject = stream;
        await localRef.current.play().catch(() => {});
      }
      setPreflightOk(true);
      push("Preflight OK — camera & mic ready");
      setPhase("idle");
    } catch (err: any) {
      setError(err.message ?? "Camera/mic permission denied");
      setPhase("error");
    }
  }

  function startMeter() {
    ackAtRef.current = Date.now();
    setElapsed(0);
    meterRef.current = setInterval(() => {
      if (ackAtRef.current) {
        setElapsed(Math.floor((Date.now() - ackAtRef.current) / 1000));
      }
    }, 1000);
  }

  const endCall = useCallback(
    async (reason = "user", opts?: { keepError?: boolean }) => {
      if (phaseRef.current === "ending") return;
      if (phaseRef.current === "ended" && !opts?.keepError) return;
      if (!opts?.keepError) {
        setPhase("ending");
      }
      stopTimers();
      controlRef.current?.hangup();
      controlRef.current?.close();
      controlRef.current = null;
      await rtcRef.current?.leave().catch(() => {});
      rtcRef.current = null;
      stopPreflightStream();

      const sid = sessionIdRef.current;
      const finalElapsed = ackAtRef.current
        ? Math.max(0, Math.floor((Date.now() - ackAtRef.current) / 1000))
        : 0;

      if (sid) {
        sessionIdRef.current = null;
        try {
          const res = await fetch("/api/session/end", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: sid, reason }),
          });
          const data = await res.json().catch(() => ({}));
          if (data.viduCloseReason) {
            push(`Vidu close_reason: ${data.viduCloseReason}`);
            if (opts?.keepError) {
              setError((prev) =>
                prev
                  ? `${prev} (reason: ${data.viduCloseReason})`
                  : `Session ended: ${data.viduCloseReason}`
              );
            }
          }
          if (typeof data.billedSeconds === "number") {
            push(`Ended (${reason}) — billed ${data.billedSeconds}s`);
          } else {
            push(`Ended (${reason}) — ${finalElapsed}s`);
          }
        } catch {
          push(`Ended (${reason}) — ${finalElapsed}s`);
        }
      }

      if (!opts?.keepError) {
        setPhase("ended");
      }
      refreshMeta();
    },
    [push, refreshMeta, setPhase, stopPreflightStream, stopTimers]
  );

  async function goLive() {
    if (
      phaseRef.current === "creating" ||
      phaseRef.current === "connecting" ||
      phaseRef.current === "live"
    ) {
      return;
    }
    if (!identityId) {
      setError("Select an identity first");
      return;
    }
    if (!costAck) {
      setError("Confirm the per-minute rate before going live");
      return;
    }
    if (!preflightOk) {
      setError("Run preflight first");
      return;
    }

    stopTimers();
    controlRef.current?.close();
    controlRef.current = null;
    await rtcRef.current?.leave().catch(() => {});
    rtcRef.current = null;

    setPhase("creating");
    setError("");
    try {
      const res = await fetch("/api/session/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identityId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Create failed");

      sessionIdRef.current = data.sessionId;
      setCapSeconds(data.capSeconds ?? null);
      setGuestUrl(data.guestUrl ?? "");
      push(`Session ${data.sessionId.slice(0, 8)}… created`);

      setPhase("connecting");
      const control = openControlSocket(
        data.wsUrl,
        data.liveId,
        data.connId,
        {
          onLog: push,
          onReady: async () => {
            await fetch("/api/session/ack", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessionId: data.sessionId }),
            });
            startMeter();
            setPhase("live");

            heartbeatRef.current = setInterval(async () => {
              try {
                const hb = await fetch("/api/session/heartbeat", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ sessionId: data.sessionId }),
                });
                if (hb.status === 409) {
                  const hbData = await hb.json().catch(() => ({}));
                  stopTimers();
                  push(
                    hbData.ended
                      ? "Credit / session limit reached"
                      : "Session ended on server"
                  );
                  void endCall(hbData.ended ? "cap_reached" : "remote");
                }
              } catch {
                /* retry next interval */
              }
            }, 15000);

            stopPreflightStream();
            await new Promise((r) => setTimeout(r, 150));

            try {
              if (!data.rtc?.token || !data.renderUid) {
                push("Missing rtc.token or renderUid — check Vidu response");
                return;
              }
              if (!localRef.current || !remoteRef.current) return;
              const rtc = await joinViduRtc({
                token: data.rtc.token,
                userId: data.rtc.user_id,
                renderUid: data.renderUid,
                localVideoEl: localRef.current,
                remoteVideoEl: remoteRef.current,
                onLog: push,
              });
              rtcRef.current = rtc;
              push("RTC joined — publishing + subscribing render");
            } catch (e: any) {
              push(`RTC error: ${e.message}`);
              setError(e.message);
            }
          },
          onFailed: (code, message) => {
            setError(`${code}: ${message}`);
            setPhase("error");
            stopTimers();
            void endCall("ws_error", { keepError: true });
          },
          onHangup: () => {
            push("Remote hangup");
            void endCall("remote");
          },
        }
      );
      controlRef.current = control;
    } catch (err: any) {
      setError(err.message ?? "Failed to go live");
      setPhase("error");
    }
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    rtcRef.current?.setMuted(next);
  }

  async function startVirtualCam() {
    const el = remoteRef.current;
    if (!el) return;
    try {
      const result = isDesktop
        ? await startDesktopVirtualCam(el)
        : captureVideoElement(el);
      setCapture(result);
      push(
        result.mode === "desktop"
          ? `Native Virtual Cam live (${result.width}x${result.height})`
          : `Virtual cam capture ${result.width}x${result.height}`
      );
    } catch (e: any) {
      push(e.message);
      setError(e.message);
    }
  }

  async function stopVirtualCam() {
    if (capture?.stopDesktop) {
      await capture.stopDesktop();
    }
    stopStream(capture?.stream);
    setCapture(null);
  }

  async function copyGuest() {
    if (!guestUrl) return;
    await navigator.clipboard.writeText(guestUrl).catch(() => {});
    setCopiedGuest(true);
    setTimeout(() => setCopiedGuest(false), 1800);
  }

  const billedMin = Math.ceil(elapsed / 60);
  const costDollars = ((billedMin * CENTS_PER_MIN) / 100).toFixed(2);
  const maxMin = capSeconds
    ? Math.floor(capSeconds / 60)
    : balanceMinutes !== null
      ? Math.floor(balanceMinutes)
      : 60;
  const capPct = maxMin > 0 ? Math.min(100, Math.round((elapsed / (maxMin * 60)) * 100)) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 animate-enter">
      {/* Upper Dark Stage */}
      <div className="relative rounded-[28px] border border-white/[0.085] bg-[#09090c] p-5 sm:p-7 overflow-hidden dot-grid">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-1/4 w-[380px] h-[220px] rounded-full blur-[110px] opacity-35 animate-aura"
          style={{
            background:
              phase === "live"
                ? "radial-gradient(circle, rgba(16,185,129,0.5) 0%, rgba(232,93,36,0.25) 70%, transparent 100%)"
                : "radial-gradient(circle, rgba(232,93,36,0.3) 0%, rgba(99,102,241,0.2) 70%, transparent 100%)",
          }}
        />

        {/* Top Stage Header */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                Studio Monitor
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-mono border ${
                  phase === "live"
                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                    : phase === "error"
                      ? "bg-red-500/15 border-red-500/30 text-red-300"
                      : "bg-white/[0.05] border-white/10 text-zinc-400"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    phase === "live"
                      ? "bg-emerald-400 animate-pulse"
                      : phase === "error"
                        ? "bg-red-400"
                        : "bg-zinc-500"
                  }`}
                />
                {phase.toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              Preflight → acknowledge rate → Go Live. Clock starts strictly on{" "}
              <code className="text-zinc-200">conn_init_ack</code>.
            </p>
          </div>

          {/* Floating HUD Telemetry Overlay (Solar reference style) */}
          <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center gap-4">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                Session Clock
              </div>
              <div className="text-xl font-mono font-semibold tabular-nums text-white">
                {Math.floor(elapsed / 60)}:
                {String(elapsed % 60).padStart(2, "0")}
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <MiniSparkline color={phase === "live" ? "#10b981" : "#e85d24"} />
          </div>
        </div>

        {identities.length === 0 && (
          <div className="relative z-10 mb-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 flex items-center justify-between gap-3">
            <span>Upload a reference face before starting a studio session.</span>
            <Link
              href="/identities"
              className="rounded-full bg-white text-black px-3.5 py-1 text-xs font-semibold tactile shrink-0"
            >
              Upload identity →
            </Link>
          </div>
        )}

        {/* Dual Video Stage */}
        <div className="relative z-10 grid gap-5 md:grid-cols-2 mb-6">
          <div className="rounded-2xl border border-white/10 bg-black/70 aspect-video relative overflow-hidden group">
            <video
              ref={localRef}
              className="absolute inset-0 w-full h-full object-cover"
              autoPlay
              playsInline
              muted
            />
            {!preflightOk && phase !== "live" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-500 text-xs gap-2">
                <Camera className="w-6 h-6 opacity-50" />
                <span>Run preflight to preview camera</span>
              </div>
            )}
            <div className="absolute top-3 left-3 glass-panel rounded-full px-3 py-1 text-[11px] font-medium text-zinc-200 flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  preflightOk ? "bg-emerald-400" : "bg-zinc-500"
                }`}
              />
              Local Camera
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/70 aspect-video relative overflow-hidden">
            <video
              ref={remoteRef}
              className="absolute inset-0 w-full h-full object-cover"
              autoPlay
              playsInline
            />
            {phase !== "live" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-500 text-xs gap-2">
                <Sparkles className="w-6 h-6 opacity-50 text-[#e85d24]" />
                <span>AI Face-Swap Output</span>
              </div>
            )}
            <div className="absolute top-3 left-3 glass-panel rounded-full px-3 py-1 text-[11px] font-medium text-zinc-200 flex items-center gap-1.5">
              <Radio
                className={`w-3 h-3 ${
                  phase === "live" ? "text-emerald-400 animate-pulse" : "text-zinc-500"
                }`}
              />
              Face-Swap Stream
            </div>
          </div>
        </div>

        {/* Floating Control Dock */}
        <div className="relative z-10 glass-panel rounded-2xl p-3.5 flex flex-wrap items-center gap-3">
          <select
            value={identityId}
            onChange={(e) => setIdentityId(e.target.value)}
            className="rounded-xl bg-black/60 border border-white/10 px-3.5 py-2 text-sm text-zinc-100 focus:outline-none focus:border-white/30"
            disabled={phase === "live" || phase === "connecting"}
          >
            <option value="">Select identity…</option>
            {identities.map((id) => (
              <option key={id.id} value={id.id}>
                {id.name}
                {id.isDefault ? " (default)" : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={runPreflight}
            disabled={phase === "live" || phase === "connecting"}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium border tactile cursor-pointer disabled:opacity-40 ${
              preflightOk
                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                : "bg-white/[0.04] border-white/10 text-zinc-200 hover:border-white/25"
            }`}
          >
            {preflightOk ? <Check className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            <span>{preflightOk ? "Preflight OK" : "Preflight"}</span>
          </button>

          {/* Veri-style pill toggle switch for billing acknowledgment */}
          <button
            type="button"
            role="switch"
            aria-checked={costAck}
            disabled={phase === "live"}
            onClick={() => setCostAck((v) => !v)}
            className="inline-flex items-center gap-2.5 rounded-xl bg-white/[0.03] border border-white/10 px-3 py-2 text-xs text-zinc-300 hover:border-white/20 tactile cursor-pointer disabled:opacity-50"
          >
            <span
              className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                costAck ? "bg-emerald-500 justify-end" : "bg-zinc-700 justify-start"
              }`}
            >
              <span className="w-3.5 h-3.5 rounded-full bg-white shadow" />
            </span>
            <span>Confirm ${(CENTS_PER_MIN / 100).toFixed(2)}/min</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={toggleMute}
              disabled={phase !== "live"}
              className="h-10 w-10 rounded-xl border border-white/10 bg-white/[0.04] flex items-center justify-center text-zinc-200 hover:border-white/25 disabled:opacity-35 tactile cursor-pointer"
              title={muted ? "Unmute mic" : "Mute mic"}
            >
              {muted ? <MicOff className="w-4 h-4 text-red-400" /> : <Mic className="w-4 h-4" />}
            </button>

            {isDesktop && (
              <button
                type="button"
                onClick={() => getDesktopBridge()?.openCompanion()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-300 hover:border-white/25 tactile cursor-pointer"
              >
                Cam Window
              </button>
            )}

            {!capture ? (
              <button
                type="button"
                onClick={startVirtualCam}
                disabled={phase !== "live"}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-white/25 disabled:opacity-35 tactile cursor-pointer"
              >
                <Video className="w-3.5 h-3.5 text-[#e85d24]" />
                <span>{isDesktop ? "Native Cam" : "Virtual Cam"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopVirtualCam}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2 text-xs font-medium text-red-300 tactile cursor-pointer"
              >
                Stop Capture
              </button>
            )}

            {phase !== "live" && phase !== "connecting" && phase !== "ending" ? (
              <button
                type="button"
                onClick={goLive}
                disabled={
                  !identityId ||
                  !preflightOk ||
                  !costAck ||
                  (balanceMinutes !== null && balanceMinutes < 1)
                }
                className="inline-flex items-center gap-2 rounded-full bg-white text-black px-5 py-2 text-sm font-semibold hover:bg-zinc-200 disabled:opacity-40 tactile cursor-pointer"
              >
                <span className="h-2 w-2 rounded-full bg-[#e85d24]" />
                <span>Go Live</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => endCall("user")}
                className="inline-flex items-center gap-2 rounded-full bg-red-500 text-white px-5 py-2 text-sm font-semibold hover:bg-red-400 tactile cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                <span>Hang Up</span>
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="relative z-10 mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}
      </div>

      {/* Lower High-Contrast Telemetry Bento Grid (Solar Reference) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Live Burn */}
        <div className="bento-light rounded-3xl p-5 flex flex-col justify-between group">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Current Burn</span>
            <CornerArrow className="text-zinc-700" />
          </div>
          <div className="my-3">
            <div className="text-3xl font-semibold tabular-nums">
              ${costDollars}
            </div>
            <div className="text-xs text-zinc-500 mt-1">
              ${(CENTS_PER_MIN / 100).toFixed(2)}/min · {billedMin} billed min
            </div>
          </div>
          <SignalTickMeter active={phase === "live"} bars={16} accentColor="#e85d24" />
        </div>

        {/* Card 2: Wallet Balance */}
        <Link
          href="/wallet"
          className="bento-light rounded-3xl p-5 flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Available Credits</span>
            <CornerArrow className="text-zinc-700" />
          </div>
          <ArcGauge
            percent={balanceMinutes !== null ? Math.min(100, balanceMinutes * 4) : 0}
            color="#10b981"
            value={balanceMinutes !== null ? balanceMinutes.toFixed(2) : "—"}
            label="Minutes in wallet"
          />
          <div className="text-[11px] text-zinc-500 text-center">
            Hard cap: {maxMin} min ({capPct}% used)
          </div>
        </Link>

        {/* Card 3: Guest Link */}
        <div className="bento-light rounded-3xl p-5 flex flex-col justify-between group">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Guest Room Link</span>
            <CornerArrow className="text-zinc-700" />
          </div>
          <div className="my-3">
            {guestUrl ? (
              <div className="space-y-2.5">
                <div className="rounded-xl bg-black/[0.06] px-3 py-2 font-mono text-[11px] text-zinc-800 truncate">
                  {guestUrl}
                </div>
                <button
                  type="button"
                  onClick={copyGuest}
                  className="inline-flex items-center gap-1.5 rounded-full bg-black text-white px-3.5 py-1.5 text-xs font-medium tactile cursor-pointer"
                >
                  {copiedGuest ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedGuest ? "Copied link" : "Copy invite link"}</span>
                </button>
              </div>
            ) : (
              <p className="text-xs text-zinc-500 leading-relaxed">
                Your single-use guest join URL appears here as soon as you go live.
              </p>
            )}
          </div>
          <div className="text-[11px] text-zinc-500">Up to 3 guests per room</div>
        </div>

        {/* Card 4: Live Event Telemetry */}
        <div className="bento-dark rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
            <span>Control & RTC Log</span>
            <span className="font-mono text-[10px] text-zinc-500">
              {log.length} events
            </span>
          </div>
          <ul className="text-[11px] text-zinc-400 font-mono space-y-1 max-h-28 overflow-auto pr-1">
            {log.length === 0 ? (
              <li className="text-zinc-600">Waiting for preflight…</li>
            ) : (
              log.map((line, i) => (
                <li key={i} className="truncate">
                  {line}
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, PhoneOff, Radio } from "lucide-react";
import { joinViduRtc, type RtcSession } from "@/lib/session/rtc";
import { SignalTickMeter } from "@/components/ui/telemetry";

export default function GuestPage() {
  const params = useParams();
  const token = String(params.token ?? "");
  const remoteRef = useRef<HTMLVideoElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);
  const rtcRef = useRef<RtcSession | null>(null);
  const guestIdRef = useRef<string | null>(null);

  const [name, setName] = useState("");
  const [status, setStatus] = useState<"idle" | "joining" | "joined" | "error">(
    "idle"
  );
  const [message, setMessage] = useState("");
  const [log, setLog] = useState<string[]>([]);

  useEffect(() => {
    const onUnload = () => {
      if (guestIdRef.current) {
        navigator.sendBeacon(
          "/api/guest/leave",
          JSON.stringify({ token, guestId: guestIdRef.current })
        );
      }
    };
    window.addEventListener("pagehide", onUnload);
    return () => {
      window.removeEventListener("pagehide", onUnload);
    };
  }, [token]);

  function push(m: string) {
    setLog((l) => [m, ...l].slice(0, 15));
  }

  async function join() {
    setStatus("joining");
    setMessage("");
    try {
      const res = await fetch("/api/guest/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, name: name || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Join failed");

      guestIdRef.current = data.guestId;
      push(`guestId=${data.guestId}`);
      if (!data.rtc?.token) {
        push("No rtc.token on session — operator may not be live yet");
        setStatus("joined");
        setMessage("Joined room registry. Waiting for RTC credentials / Spike 01.");
        return;
      }

      if (!remoteRef.current || !localRef.current) {
        throw new Error("Video elements missing");
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        localRef.current.srcObject = stream;
      } catch {
        push("Mic permission denied — audio may not publish");
      }

      try {
        const rtc = await joinViduRtc({
          token: data.rtc.token,
          userId: data.rtc.userId,
          renderUid: data.renderUid,
          localVideoEl: localRef.current,
          remoteVideoEl: remoteRef.current,
          onLog: push,
        });
        rtcRef.current = rtc;
        setStatus("joined");
        setMessage(
          "Connected to studio room."
        );
      } catch (e: any) {
        setStatus("error");
        setMessage(
          `RTC join failed: ${e.message}`
        );
        push(e.message);
      }
    } catch (err: any) {
      setStatus("error");
      setMessage(err.message ?? "Failed to join");
    }
  }

  async function leave() {
    await rtcRef.current?.leave().catch(() => {});
    rtcRef.current = null;
    if (guestIdRef.current) {
      await fetch("/api/guest/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, guestId: guestIdRef.current }),
      }).catch(() => {});
      guestIdRef.current = null;
    }
    setStatus("idle");
    setMessage("Left call");
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#060608] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 left-1/2 -translate-x-1/2 w-[480px] h-[280px] rounded-full blur-[120px] opacity-35 animate-aura"
        style={{
          background:
            "radial-gradient(circle, rgba(16,185,129,0.4) 0%, rgba(232,93,36,0.22) 70%, transparent 100%)",
        }}
      />

      <div className="w-full max-w-2xl relative z-10 space-y-5 animate-enter">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="h-7 w-7 rounded-lg bg-white text-black flex items-center justify-center text-xs font-bold">
              r
            </span>
            <div>
              <h1 className="text-base font-semibold leading-tight">Join Live Room</h1>
              <p className="text-zinc-500 text-xs">Guest access · no account needed</p>
            </div>
          </div>
          <SignalTickMeter active={status === "joined"} bars={10} accentColor="#10b981" />
        </div>

        <div className="rounded-[26px] border border-white/10 bg-[#09090c] aspect-video relative overflow-hidden shadow-2xl">
          <video
            ref={remoteRef}
            className="absolute inset-0 w-full h-full object-cover"
            autoPlay
            playsInline
          />
          {status !== "joined" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-zinc-500 text-xs">
              <div className="relative h-14 w-14 rounded-full border border-white/15 flex items-center justify-center">
                {status === "joining" && (
                  <span className="absolute inset-0 rounded-full border border-emerald-400 animate-pulse-ring" />
                )}
                <Radio className="w-5 h-5 text-emerald-400" />
              </div>
              <span>
                {status === "joining" ? "Connecting to studio…" : "Ready to join host stream"}
              </span>
            </div>
          )}
          <span className="absolute top-3 left-3 glass-panel rounded-full px-3 py-1 text-[11px] font-medium text-zinc-200">
            Host Stream
          </span>
        </div>
        <video ref={localRef} className="hidden" autoPlay playsInline muted />

        <div className="glass-panel rounded-2xl p-3 flex flex-wrap gap-3 items-center">
          {status !== "joined" ? (
            <>
              <input
                type="text"
                placeholder="Your display name (optional)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex-1 min-w-[180px] rounded-xl bg-black/50 border border-white/10 px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/30"
              />
              <button
                type="button"
                onClick={join}
                disabled={status === "joining"}
                className="group inline-flex items-center gap-3 rounded-full bg-white text-black pl-5 pr-2 py-2 text-sm font-semibold hover:bg-zinc-200 disabled:opacity-50 tactile cursor-pointer"
              >
                <span>{status === "joining" ? "Joining…" : "Join Call"}</span>
                <span className="h-7 w-7 rounded-full bg-black text-white flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={leave}
              className="inline-flex items-center gap-2 rounded-full bg-red-500 hover:bg-red-400 text-white px-5 py-2 text-sm font-semibold tactile cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Leave Call</span>
            </button>
          )}
        </div>

        {message && (
          <p
            className={`text-xs rounded-xl px-3.5 py-2 border ${
              status === "error"
                ? "text-red-300 bg-red-950/40 border-red-900/50"
                : "text-emerald-300 bg-emerald-950/40 border-emerald-900/50"
            }`}
          >
            {message}
          </p>
        )}

        {log.length > 0 && (
          <ul className="text-[11px] text-zinc-500 font-mono space-y-0.5 px-1">
            {log.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

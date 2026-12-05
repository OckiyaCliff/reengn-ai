"use client";

import { useCallback, useEffect, useState } from "react";
import { createRealtimeClient, type SealedLiveQuery } from "@neon/realtime/client";
import type { LiveSessionRealtimeRow } from "@/lib/neon-realtime";

type Row = {
  id: string;
  state: string;
  email: string | null;
  identity: string;
  elapsed: number;
  burnCentsPerMin: number;
  capSeconds: number;
};

export default function AdminLiveBoard() {
  const [sessions, setSessions] = useState<Row[]>([]);
  const [rate, setRate] = useState(0);
  const [error, setError] = useState("");
  const [rtLive, setRtLive] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/admin/sessions");
    if (!res.ok) {
      setError(res.status === 403 ? "Admin only" : "Failed to load");
      return;
    }
    const data = await res.json();
    setSessions(data.sessions ?? []);
    setRate(data.rateCentsPerMin ?? 0);
    setError("");
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);

    let closed = false;
    let offChange: (() => void) | null = null;
    let sub: { unsubscribe: () => void; renew: (q: SealedLiveQuery<LiveSessionRealtimeRow>) => Promise<void> } | null = null;
    let client: ReturnType<typeof createRealtimeClient> | null = null;

    const sealQuery = async (): Promise<{
      url: string;
      sealed: SealedLiveQuery<LiveSessionRealtimeRow>;
    } | null> => {
      const res = await fetch("/api/realtime/sessions", { method: "POST" });
      if (!res.ok) return null;
      return res.json();
    };

    sealQuery()
      .then((initial) => {
        if (closed || !initial) return;
        client = createRealtimeClient({ url: initial.url });
        const s = client.subscribe(initial.sealed);
        sub = s;
        offChange = s.onChange((snapshot) => {
          if (snapshot.status === "live") {
            setRtLive(true);
            void refresh();
          } else if (snapshot.status === "stale") {
            void sealQuery()
              .then((next) => (next ? s.renew(next.sealed) : undefined))
              .catch(() => setRtLive(false));
          } else if (snapshot.status === "error") {
            setRtLive(false);
          }
        });
      })
      .catch(() => {
        setRtLive(false);
      });

    return () => {
      closed = true;
      clearInterval(t);
      offChange?.();
      sub?.unsubscribe();
      client?.close();
    };
  }, [refresh]);

  async function kill(sessionId: string) {
    if (!confirm("Kill this session?")) return;
    await fetch("/api/admin/sessions/kill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    refresh();
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-2">Live sessions</h1>
      <p className="text-zinc-400 text-sm mb-6">
        {rtLive ? "Neon Realtime connected" : "Auto-refresh 5s"} · sell rate $
        {(rate / 100).toFixed(2)}/min (cost + 50%)
      </p>
      {error && <p className="text-red-400 text-sm mb-4">{error}</p>}
      <div className="rounded-xl border border-zinc-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-zinc-900 text-zinc-400">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Session</th>
              <th className="text-left px-4 py-3 font-medium">User</th>
              <th className="text-left px-4 py-3 font-medium">Identity</th>
              <th className="text-left px-4 py-3 font-medium">Elapsed</th>
              <th className="text-left px-4 py-3 font-medium">Burn</th>
              <th className="text-left px-4 py-3 font-medium">State</th>
              <th className="text-right px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sessions.length === 0 ? (
              <tr className="border-t border-zinc-800">
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                  No live sessions
                </td>
              </tr>
            ) : (
              sessions.map((s) => (
                <tr key={s.id} className="border-t border-zinc-800">
                  <td className="px-4 py-3 font-mono text-xs">{s.id.slice(0, 10)}…</td>
                  <td className="px-4 py-3">{s.email}</td>
                  <td className="px-4 py-3">{s.identity}</td>
                  <td className="px-4 py-3 font-mono">
                    {Math.floor(s.elapsed / 60)}:{String(s.elapsed % 60).padStart(2, "0")}
                  </td>
                  <td className="px-4 py-3">
                    ${(s.burnCentsPerMin / 100).toFixed(2)}/min
                  </td>
                  <td className="px-4 py-3">{s.state}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => kill(s.id)}
                      className="text-red-400 hover:text-red-300 text-xs"
                    >
                      Kill
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

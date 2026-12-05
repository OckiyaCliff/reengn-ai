"use client";

import { useCallback, useEffect, useState } from "react";

type AdminUserRow = {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  status: "TRIAL" | "ACTIVE" | "SUSPENDED" | "CLOSED";
  minutes: number;
  sessions: number;
  identities: number;
  createdAt: string;
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/users");
    if (!res.ok) {
      setError("Failed to load users");
      return;
    }
    const data = await res.json();
    setUsers(data.users ?? []);
    setError("");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function adjustCredits(userId: string) {
    const raw = prompt("Minutes to add (negative to deduct):", "5");
    if (!raw) return;
    const adjustMinutes = Number(raw);
    if (!Number.isFinite(adjustMinutes) || adjustMinutes === 0) return;

    await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, adjustMinutes }),
    });
    load();
  }

  async function toggleSuspend(u: AdminUserRow) {
    const nextStatus = u.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    if (!confirm(`Set ${u.email} to ${nextStatus}?`)) return;
    await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id, status: nextStatus }),
    });
    load();
  }

  const filtered = users.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      (u.name ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Users</h1>
          <p className="text-zinc-400 text-sm">{users.length} total accounts</p>
        </div>
        <input
          type="text"
          placeholder="Filter by email or name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-sm w-64"
        />
      </div>

      {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

      <div className="rounded-xl border border-zinc-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-zinc-900 text-zinc-400">
            <tr>
              <th className="text-left px-4 py-3 font-medium">User</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-left px-4 py-3 font-medium">Role</th>
              <th className="text-right px-4 py-3 font-medium">Balance</th>
              <th className="text-right px-4 py-3 font-medium">Sessions</th>
              <th className="text-right px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id} className="border-t border-zinc-800">
                <td className="px-4 py-3">
                  <div>{u.email}</div>
                  {u.name && <div className="text-xs text-zinc-500">{u.name}</div>}
                </td>
                <td className="px-4 py-3 text-xs font-mono">{u.status}</td>
                <td className="px-4 py-3 text-xs font-mono">{u.role}</td>
                <td className="px-4 py-3 text-right font-mono">
                  {u.minutes.toFixed(2)} min
                </td>
                <td className="px-4 py-3 text-right font-mono">{u.sessions}</td>
                <td className="px-4 py-3 text-right space-x-3">
                  <button
                    onClick={() => adjustCredits(u.id)}
                    className="text-emerald-400 hover:text-emerald-300 text-xs"
                  >
                    ± Credits
                  </button>
                  <button
                    onClick={() => toggleSuspend(u)}
                    className="text-amber-400 hover:text-amber-300 text-xs"
                  >
                    {u.status === "SUSPENDED" ? "Unsuspend" : "Suspend"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

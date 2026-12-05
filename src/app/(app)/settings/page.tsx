"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { ArrowRight, ShieldAlert } from "lucide-react";

type AccountInfo = {
  email: string;
  name: string;
  role: string;
  status: string;
  hasPassword: boolean;
  createdAt: string;
};

export default function SettingsPage() {
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [name, setName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((d) => {
        if (d.email) {
          setAccount(d);
          setName(d.name ?? "");
        }
      })
      .catch(() => {});
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Update failed");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setMessage("Settings saved.");
  }

  async function closeAccount() {
    if (
      !confirm(
        "Close your account? Active sessions will be stopped and you will be signed out."
      )
    ) {
      return;
    }
    const res = await fetch("/api/account", { method: "DELETE" });
    if (res.ok) {
      await signOut({ callbackUrl: "/" });
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-enter">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-zinc-400 text-sm mt-1">
          Account telemetry, credentials, and closure controls.
        </p>
      </div>

      {account && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="bento-light rounded-3xl p-4">
            <div className="text-[11px] text-zinc-500">Email</div>
            <div className="text-sm font-medium mt-1 truncate">{account.email}</div>
          </div>
          <div className="bento-light rounded-3xl p-4">
            <div className="text-[11px] text-zinc-500">Status</div>
            <div className="text-sm font-mono font-semibold mt-1">{account.status}</div>
          </div>
          <div className="bento-light rounded-3xl p-4">
            <div className="text-[11px] text-zinc-500">Role</div>
            <div className="text-sm font-mono font-semibold mt-1">{account.role}</div>
          </div>
        </div>
      )}

      <form
        onSubmit={saveProfile}
        className="bento-dark rounded-3xl p-6 space-y-4"
      >
        <h2 className="font-semibold text-base">Profile & Password</h2>
        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
            Display Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl bg-black/60 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
          />
        </div>

        {account?.hasPassword && (
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Current password (required only to change password)
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl bg-black/60 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
            New password (optional, min 8 chars)
          </label>
          <input
            type="password"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl bg-black/60 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
          />
        </div>

        {message && (
          <p className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-900/50 rounded-xl px-3.5 py-2">
            {message}
          </p>
        )}
        {error && (
          <p className="text-xs text-red-300 bg-red-950/40 border border-red-900/50 rounded-xl px-3.5 py-2">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="group inline-flex items-center gap-3 rounded-full bg-white text-black pl-5 pr-2 py-2 text-sm font-semibold hover:bg-zinc-200 disabled:opacity-50 tactile cursor-pointer"
        >
          <span>{saving ? "Saving…" : "Save changes"}</span>
          <span className="h-7 w-7 rounded-full bg-black text-white flex items-center justify-center">
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </button>
      </form>

      <div className="rounded-3xl border border-red-900/50 bg-red-950/20 p-6 space-y-3">
        <div className="flex items-center gap-2 text-red-300 font-medium text-sm">
          <ShieldAlert className="w-4 h-4" />
          <span>Close account</span>
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed">
          Closing your account immediately disables sign-in and terminates any
          active studio sessions.
        </p>
        <button
          type="button"
          onClick={closeAccount}
          className="rounded-full border border-red-500/40 text-red-300 hover:bg-red-500/15 px-4 py-2 text-xs font-medium tactile cursor-pointer"
        >
          Close my account
        </button>
      </div>
    </div>
  );
}

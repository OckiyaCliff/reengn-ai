"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

const OAUTH_ERROR_MAP: Record<string, string> = {
  OAuthSignin: "Could not start Google sign-in. Check network or OAuth config.",
  OAuthCallback: "Google callback failed. Verify redirect URI matches /api/auth/callback/google.",
  OAuthAccountNotLinked: "This email is registered with another sign-in method.",
  AccessDenied: "Account suspended or access denied.",
  Default: "Sign-in failed. Please try again.",
};

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    if (code) {
      setError(OAUTH_ERROR_MAP[code] ?? OAUTH_ERROR_MAP.Default);
    }
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Invalid email or password");
    } else {
      window.location.href = "/studio";
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#060608] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] rounded-full blur-[120px] opacity-40 animate-aura"
        style={{
          background:
            "radial-gradient(circle, rgba(232,93,36,0.35) 0%, rgba(16,185,129,0.2) 60%, transparent 100%)",
        }}
      />

      <div className="w-full max-w-sm relative z-10 animate-enter">
        <Link
          href="/"
          className="inline-flex items-center gap-2 mb-8 text-sm font-semibold text-white"
        >
          <span className="h-7 w-7 rounded-lg bg-white text-black flex items-center justify-center text-xs font-bold">
            r
          </span>
          <span>reengn</span>
        </Link>

        <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
            <p className="text-zinc-400 text-sm mt-1">
              Sign in to access your studio and credits.
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@domain.com"
                className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/30 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white/30 transition"
              />
            </div>
            {error && (
              <p className="text-xs text-red-400 bg-red-950/40 border border-red-900/50 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="group w-full flex items-center justify-between rounded-full bg-white text-black pl-5 pr-2 py-2 text-sm font-semibold hover:bg-zinc-200 disabled:opacity-50 tactile cursor-pointer"
            >
              <span>{loading ? "Signing in…" : "Sign in"}</span>
              <span className="h-7 w-7 rounded-full bg-black text-white flex items-center justify-center">
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-white/10" />
            <span className="flex-shrink mx-3 text-[11px] text-zinc-500">or</span>
            <div className="flex-grow border-t border-white/10" />
          </div>

          <button
            type="button"
            onClick={() => signIn("google", { callbackUrl: "/studio" })}
            className="w-full rounded-full border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] py-2.5 text-sm font-medium text-zinc-200 tactile cursor-pointer"
          >
            Continue with Google
          </button>
        </div>

        <p className="mt-6 text-center text-sm text-zinc-500">
          No account?{" "}
          <Link href="/signup" className="text-white hover:underline">
            Start free trial
          </Link>
        </p>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Star, Trash2, Upload, UserCheck } from "lucide-react";
import { detectSingleFace, loadImageFromFile } from "@/lib/face-detect";
import { CornerArrow } from "@/components/ui/telemetry";

type Identity = {
  id: string;
  name: string;
  isDefault: boolean;
  faceDetected: boolean;
  defaultEditing: string | null;
  createdAt: string;
};

const MAX_BYTES = 4 * 1024 * 1024;
const MIN_SIDE = 768;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function IdentitiesPage() {
  const [identities, setIdentities] = useState<Identity[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [manualConfirm, setManualConfirm] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [dimensions, setDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/identities");
    if (res.ok) {
      const data = await res.json();
      setIdentities(data.identities ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function clearPending() {
    setPendingFile(null);
    setNeedsConfirm(false);
    setDimensions(null);
    setPreviewUrl(null);
  }

  async function uploadFile(file: File, faceOk: boolean) {
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("name", name || file.name.replace(/\.[^.]+$/, "") || "Identity");
      fd.set("faceDetected", faceOk ? "true" : "false");

      const res = await fetch("/api/identities/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");

      setName("");
      setManualConfirm(false);
      clearPending();
      await refresh();
    } catch (err: any) {
      setError(err.message ?? "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function onFile(file: File | null) {
    if (!file) return;
    setError("");
    setPendingFile(null);
    setNeedsConfirm(false);
    setDimensions(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setError("Use a JPEG, PNG, or WebP portrait image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Image must be 4 MB or smaller.");
      return;
    }

    const objUrl = URL.createObjectURL(file);
    setPreviewUrl(objUrl);
    setUploading(true);
    try {
      const img = await loadImageFromFile(file);
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      setDimensions(dims);
      if (Math.min(dims.width, dims.height) < MIN_SIDE) {
        throw new Error(
          `Image must be at least ${MIN_SIDE}px on its shortest side (got ${dims.width}×${dims.height}).`
        );
      }

      const check = await detectSingleFace(img);
      if (check.ok) {
        await uploadFile(file, true);
        return;
      }

      if (check.count === -1) {
        if (manualConfirm) {
          await uploadFile(file, true);
        } else {
          setPendingFile(file);
          setNeedsConfirm(true);
        }
        return;
      }

      throw new Error(check.reason);
    } catch (err: any) {
      setError(err.message ?? "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function setDefault(id: string) {
    setError("");
    const res = await fetch(`/api/identities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault: true }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not update default");
      return;
    }
    await refresh();
  }

  async function remove(id: string) {
    if (!confirm("Delete this identity?")) return;
    setError("");
    const res = await fetch(`/api/identities/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not delete identity");
      return;
    }
    await refresh();
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-enter">
      {/* Upper Ambient Upload Panel */}
      <div className="relative rounded-[28px] border border-white/[0.085] bg-[#09090c] p-6 sm:p-8 overflow-hidden dot-grid">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-10 w-72 h-72 rounded-full blur-[110px] opacity-35 animate-aura"
          style={{
            background:
              "radial-gradient(circle, rgba(16,185,129,0.45) 0%, rgba(232,93,36,0.25) 70%, transparent 100%)",
          }}
        />

        <div className="relative z-10 grid gap-6 md:grid-cols-12 items-center">
          <div className="md:col-span-7 space-y-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Identities</h1>
              <p className="text-zinc-400 text-sm mt-1">
                Frontal portrait (JPEG/PNG/WebP, ≤4 MB, shortest side ≥768px,
                single clear face).
              </p>
            </div>

            <input
              type="text"
              placeholder="Identity label (e.g. Studio Host)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl bg-black/60 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/30"
            />

            <button
              type="button"
              role="switch"
              aria-checked={manualConfirm}
              onClick={() => setManualConfirm((v) => !v)}
              className="flex items-center gap-3 text-left text-xs text-zinc-400 cursor-pointer"
            >
              <span
                className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                  manualConfirm ? "bg-emerald-500 justify-end" : "bg-zinc-700 justify-start"
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-white shadow" />
              </span>
              <span>
                Skip prompt &amp; pre-confirm 1 clear face (used when browser
                auto-scan is disabled)
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <label className="group inline-flex cursor-pointer items-center gap-3 rounded-full bg-white text-black pl-5 pr-2 py-2 text-sm font-semibold hover:bg-zinc-200 tactile">
                <span>
                  {uploading
                    ? "Validating & uploading…"
                    : pendingFile
                    ? "Choose another portrait"
                    : "Upload portrait"}
                </span>
                <span className="h-7 w-7 rounded-full bg-black text-white flex items-center justify-center">
                  <Upload className="w-3.5 h-3.5" />
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.currentTarget.value = "";
                    onFile(f);
                  }}
                />
              </label>
            </div>

            {needsConfirm && pendingFile && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/25 p-4 space-y-3">
                <p className="text-xs text-emerald-100/90 leading-relaxed">
                  Browser automatic face detection isn&apos;t active here (Chrome
                  disables the experimental{" "}
                  <code className="font-mono text-emerald-300">FaceDetector</code>{" "}
                  API by default on Linux/some builds). Check the preview and
                  confirm it shows{" "}
                  <strong className="text-white">one clear frontal face</strong>.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => uploadFile(pendingFile, true)}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-500 text-black px-4 py-1.5 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-50 cursor-pointer tactile"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Confirm 1 clear face &amp; upload
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={clearPending}
                    className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-300 bg-red-950/50 border border-red-900/50 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}
          </div>

          <div className="md:col-span-5 flex justify-center">
            <div className="w-48 h-48 rounded-3xl glass-panel flex flex-col items-center justify-center overflow-hidden relative">
              {previewUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                  {dimensions && (
                    <span className="absolute bottom-2 right-2 rounded-full bg-black/75 border border-white/10 px-2 py-0.5 text-[10px] font-mono text-zinc-200">
                      {dimensions.width}×{dimensions.height}
                    </span>
                  )}
                </>
              ) : (
                <div className="text-center p-4 space-y-2 text-zinc-500">
                  <UserCheck className="w-7 h-7 mx-auto opacity-60" />
                  <div className="text-xs">1 face · ≥768px</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Saved Identities Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Saved portraits</h2>
          <span className="text-xs font-mono text-zinc-500">
            {identities.length} / 25
          </span>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-32 rounded-3xl bg-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        ) : identities.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 p-12 text-center text-zinc-500 text-sm">
            No identities yet. Upload your first reference face above.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {identities.map((id) => (
              <div
                key={id.id}
                className={`rounded-3xl p-5 flex flex-col justify-between group ${
                  id.isDefault ? "bento-light" : "bento-dark"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      <span>{id.name}</span>
                      {id.isDefault && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold">
                          <Check className="w-3 h-3" /> Default
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-xs mt-1 ${
                        id.isDefault ? "text-zinc-500" : "text-zinc-400"
                      }`}
                    >
                      {id.defaultEditing}
                    </div>
                  </div>
                  <CornerArrow
                    className={id.isDefault ? "text-zinc-700" : "text-zinc-500"}
                  />
                </div>

                <div className="mt-6 pt-3 border-t border-current/10 flex items-center justify-between text-xs">
                  <span className="font-mono opacity-60">
                    {new Date(id.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-2">
                    {!id.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDefault(id.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-zinc-300 hover:text-white hover:border-white/30 tactile cursor-pointer"
                      >
                        <Star className="w-3 h-3" /> Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(id.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 tactile cursor-pointer ${
                        id.isDefault
                          ? "text-red-600 hover:bg-red-500/10"
                          : "text-red-400 hover:bg-red-500/10"
                      }`}
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

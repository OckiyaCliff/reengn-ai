/**
 * Browser & Desktop-native helpers for the virtual-camera path.
 *
 * - Inside reengn Desktop (Electron): captures RGB24 frames from <video> and streams
 *   them via IPC to the native Python pyvirtualcam worker (no OBS UI required).
 * - In standard browsers (Chrome/Edge/iOS Safari): captures MediaStream via captureStream().
 */

export type ReengnDesktopBridge = {
  isDesktop: boolean;
  openCompanion: () => Promise<boolean>;
  getConfig: () => Promise<{
    studioUrl: string;
    platform: string;
    version: string;
    packaged?: boolean;
  }>;
  openExternal: (url: string) => Promise<void>;
  virtualCam: {
    start: (opts: {
      width: number;
      height: number;
      fps?: number;
      device?: string;
    }) => Promise<{ ok: boolean; device?: string | null; error?: string }>;
    stop: () => Promise<{ ok: boolean }>;
    status: () => Promise<{
      running: boolean;
      device: string | null;
      frames: number;
      dropped?: number;
      error: string | null;
      platform: string;
    }>;
    sendFrame: (frame: {
      width: number;
      height: number;
      data: Uint8Array;
    }) => Promise<{ ok: boolean; frames?: number; error?: string }>;
  };
};

export function getDesktopBridge(): ReengnDesktopBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { reengnDesktop?: ReengnDesktopBridge })
    .reengnDesktop;
  return bridge?.isDesktop ? bridge : null;
}

export type CaptureResult = {
  mode: "browser" | "desktop";
  stream?: MediaStream;
  stopDesktop?: () => Promise<void>;
  width: number;
  height: number;
  frameRate: number | null;
  tracks: { kind: string; label: string; readyState: string }[];
};

/**
 * Capture frames from a playing HTMLVideoElement (browser MediaStream path).
 */
export function captureVideoElement(video: HTMLVideoElement): CaptureResult {
  if (!video.srcObject && !video.src) {
    throw new Error("Video element has no source");
  }

  const anyVideo = video as HTMLVideoElement & {
    captureStream?: (frameRate?: number) => MediaStream;
    mozCaptureStream?: (frameRate?: number) => MediaStream;
  };

  const stream =
    anyVideo.captureStream?.(30) ?? anyVideo.mozCaptureStream?.(30) ?? null;

  if (!stream) {
    throw new Error(
      "captureStream is not supported in this browser. Use Chrome/Edge or the reengn Desktop app."
    );
  }

  const videoTrack = stream.getVideoTracks()[0];
  const settings = videoTrack?.getSettings() ?? {};

  return {
    mode: "browser",
    stream,
    width: settings.width ?? video.videoWidth,
    height: settings.height ?? video.videoHeight,
    frameRate: settings.frameRate ?? null,
    tracks: stream.getTracks().map((t) => ({
      kind: t.kind,
      label: t.label,
      readyState: t.readyState,
    })),
  };
}

/**
 * Start native desktop virtual camera frame pump over Electron IPC.
 */
export async function startDesktopVirtualCam(
  video: HTMLVideoElement,
  opts?: { width?: number; height?: number; fps?: number }
): Promise<CaptureResult> {
  const bridge = getDesktopBridge();
  if (!bridge) {
    throw new Error("Desktop virtual camera bridge not available");
  }

  const width = (opts?.width ?? video.videoWidth) || 1280;
  const height = (opts?.height ?? video.videoHeight) || 720;
  const fps = opts?.fps ?? 30;

  const started = await bridge.virtualCam.start({ width, height, fps });
  if (!started.ok) {
    throw new Error(started.error || "Failed to start native virtual camera");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    await bridge.virtualCam.stop().catch(() => {});
    throw new Error("Canvas 2D context unavailable");
  }

  const rgbBuf = new Uint8Array(width * height * 3);
  let active = true;
  let inFlight = false;

  const timer = setInterval(() => {
    if (!active || inFlight || video.readyState < 2) return;
    inFlight = true;
    ctx.drawImage(video, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
      rgbBuf[j] = rgba[i];
      rgbBuf[j + 1] = rgba[i + 1];
      rgbBuf[j + 2] = rgba[i + 2];
    }
    bridge.virtualCam
      .sendFrame({ width, height, data: rgbBuf })
      .catch(() => {})
      .finally(() => {
        inFlight = false;
      });
  }, Math.round(1000 / fps));

  const stopDesktop = async () => {
    active = false;
    clearInterval(timer);
    await bridge.virtualCam.stop().catch(() => {});
  };

  return {
    mode: "desktop",
    stopDesktop,
    width,
    height,
    frameRate: fps,
    tracks: [
      {
        kind: "video",
        label: started.device || "reengn Cam (Native)",
        readyState: "live",
      },
    ],
  };
}

export function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop());
}

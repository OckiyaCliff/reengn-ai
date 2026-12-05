/**
 * Browser-side helpers for the virtual-camera spike.
 *
 * Pure web: capture the rendered face-swap <video> as a MediaStream.
 * System-wide virtual camera requires a desktop companion (see docs/spikes/02-virtual-camera.md).
 */

export type CaptureResult = {
  stream: MediaStream;
  width: number;
  height: number;
  frameRate: number | null;
  tracks: { kind: string; label: string; readyState: string }[];
};

/**
 * Capture frames from a playing HTMLVideoElement.
 * Requires the video to have loaded and ideally be playing.
 */
export function captureVideoElement(
  video: HTMLVideoElement
): CaptureResult {
  if (!video.srcObject && !video.src) {
    throw new Error("Video element has no source");
  }

  // captureStream is widely supported in Chromium; Firefox needs prefixed in older versions
  const anyVideo = video as HTMLVideoElement & {
    captureStream?: (frameRate?: number) => MediaStream;
    mozCaptureStream?: (frameRate?: number) => MediaStream;
  };

  const stream =
    anyVideo.captureStream?.(30) ??
    anyVideo.mozCaptureStream?.(30) ??
    null;

  if (!stream) {
    throw new Error(
      "captureStream is not supported in this browser. Use Chrome/Edge for the spike."
    );
  }

  const videoTrack = stream.getVideoTracks()[0];
  const settings = videoTrack?.getSettings() ?? {};

  return {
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
 * Optional: draw video frames to a canvas and produce a new stream.
 * Useful when you need to composite a badge or letterbox before virtual-cam.
 */
export function captureViaCanvas(
  video: HTMLVideoElement,
  opts?: { width?: number; height?: number; fps?: number }
): CaptureResult {
  const width = (opts?.width ?? video.videoWidth) || 1280;
  const height = (opts?.height ?? video.videoHeight) || 720;
  const fps = opts?.fps ?? 30;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D not available");

  let stopped = false;
  const draw = () => {
    if (stopped) return;
    ctx.drawImage(video, 0, 0, width, height);
    // Optional: AI-generated badge
    // ctx.fillStyle = "rgba(0,0,0,0.5)";
    // ctx.fillText("AI", 12, height - 12);
    requestAnimationFrame(draw);
  };
  draw();

  const stream = canvas.captureStream(fps);
  const stopAll = () => {
    stopped = true;
    stream.getTracks().forEach((t) => t.stop());
  };
  // attach for convenience
  (stream as any).__stopCapture = stopAll;

  return {
    stream,
    width,
    height,
    frameRate: fps,
    tracks: stream.getTracks().map((t) => ({
      kind: t.kind,
      label: t.label,
      readyState: t.readyState,
    })),
  };
}

export function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop());
}

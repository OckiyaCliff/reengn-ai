/**
 * Client-side single-face check using the browser Shape Detection API
 * (FaceDetector) when available (Chromium). Falls back to a manual
 * confirmation path — never silently accepts multi-face or empty images.
 */

export type FaceCheckResult =
  | { ok: true; count: 1; method: "facedetector" | "manual" }
  | { ok: false; count: number; reason: string; method: "facedetector" | "manual" };

export async function detectSingleFace(
  source: HTMLImageElement | ImageBitmap | HTMLCanvasElement
): Promise<FaceCheckResult> {
  const FaceDetectorCtor = (window as any).FaceDetector;
  if (typeof FaceDetectorCtor !== "function") {
    return {
      ok: false,
      count: -1,
      reason:
        "Automatic face scan is not enabled in this browser. Confirm below that your portrait shows one clear frontal face.",
      method: "facedetector",
    };
  }

  try {
    const detector = new FaceDetectorCtor({
      fastMode: true,
      maxDetectedFaces: 5,
    });
    const faces = await detector.detect(source);
    const count = faces?.length ?? 0;
    if (count === 1) {
      return { ok: true, count: 1, method: "facedetector" };
    }
    if (count === 0) {
      return {
        ok: false,
        count: 0,
        reason: "No face detected. Use a clear frontal photo.",
        method: "facedetector",
      };
    }
    return {
      ok: false,
      count,
      reason: `Found ${count} faces. Upload a photo with exactly one person.`,
      method: "facedetector",
    };
  } catch {
    return {
      ok: false,
      count: -1,
      reason:
        "Automatic face scan could not run in this browser. Confirm below that your portrait shows one clear frontal face.",
      method: "facedetector",
    };
  }
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not load image"));
    };
    img.src = url;
  });
}

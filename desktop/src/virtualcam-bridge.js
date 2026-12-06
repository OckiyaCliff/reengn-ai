/**
 * Native virtual camera bridge for Electron main process.
 * Spawns the Python pyvirtualcam worker and streams RGB24 frames to it.
 * Does NOT require running the OBS Studio UI — only the OS virtual-cam driver.
 */

const { app } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

/** @type {import('child_process').ChildProcessWithoutNullStreams | null} */
let worker = null;
let workerDevice = null;
let lastError = null;
let frameCount = 0;
let droppedFrames = 0;
let draining = false;

function workerScriptPath() {
  if (app && app.isPackaged) {
    return path.join(process.resourcesPath, "native", "virtualcam", "worker.py");
  }
  return path.join(__dirname, "..", "native", "virtualcam", "worker.py");
}

function resolvePython() {
  if (process.env.REENGN_PYTHON) return process.env.REENGN_PYTHON;
  return process.platform === "win32" ? "python" : "python3";
}

function isRunning() {
  return Boolean(worker && !worker.killed && worker.exitCode === null);
}

function status() {
  return {
    running: isRunning(),
    device: workerDevice,
    frames: frameCount,
    dropped: droppedFrames,
    error: lastError,
    platform: process.platform,
  };
}

/**
 * @param {{ width?: number, height?: number, fps?: number, device?: string }} opts
 */
function start(opts = {}) {
  if (isRunning()) {
    return { ok: true, already: true, device: workerDevice };
  }

  lastError = null;
  frameCount = 0;
  droppedFrames = 0;
  draining = false;
  workerDevice = null;

  const script = workerScriptPath();
  if (!fs.existsSync(script)) {
    lastError = `Worker script missing: ${script}`;
    return { ok: false, error: lastError };
  }

  const width = opts.width || 1280;
  const height = opts.height || 720;
  const fps = opts.fps || 30;
  const args = [
    script,
    "--width",
    String(width),
    "--height",
    String(height),
    "--fps",
    String(fps),
  ];
  if (opts.device) args.push("--device", opts.device);

  const py = resolvePython();
  try {
    worker = spawn(py, args, {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });
  } catch (e) {
    lastError = e.message || String(e);
    worker = null;
    return { ok: false, error: lastError };
  }

  worker.stdin.on("drain", () => {
    draining = false;
  });

  worker.stdin.on("error", () => {
    draining = false;
  });

  worker.stderr.setEncoding("utf8");
  worker.stderr.on("data", (chunk) => {
    const lines = String(chunk).split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      if (line.startsWith("OK device=")) {
        workerDevice = line.slice("OK device=".length).split(" ")[0];
      }
      if (line.startsWith("ERROR:")) {
        lastError = line.slice(6).trim();
      }
      // eslint-disable-next-line no-console
      console.log("[virtualcam]", line);
    }
  });

  worker.on("exit", (code) => {
    // eslint-disable-next-line no-console
    console.log("[virtualcam] worker exit", code);
    if (code && code !== 0 && !lastError) {
      lastError = `Worker exited with code ${code}`;
    }
    draining = false;
    worker = null;
  });

  worker.on("error", (err) => {
    lastError = err.message;
    draining = false;
    worker = null;
  });

  return { ok: true, device: workerDevice, pid: worker.pid };
}

function stop() {
  draining = false;
  if (!worker) return { ok: true };
  try {
    worker.stdin.end();
  } catch {
    /* ignore */
  }
  try {
    worker.kill("SIGTERM");
  } catch {
    /* ignore */
  }
  worker = null;
  workerDevice = null;
  return { ok: true };
}

/**
 * Convert RGBA buffer to RGB24 if caller supplied 4-channel pixels.
 */
function ensureRgb24(width, height, buf) {
  const expectedRgb = width * height * 3;
  const expectedRgba = width * height * 4;
  if (buf.length === expectedRgb) return buf;
  if (buf.length === expectedRgba) {
    const out = Buffer.allocUnsafe(expectedRgb);
    for (let i = 0, j = 0; i < expectedRgba; i += 4, j += 3) {
      out[j] = buf[i];
      out[j + 1] = buf[i + 1];
      out[j + 2] = buf[i + 2];
    }
    return out;
  }
  return buf;
}

/**
 * Send one RGB24 (or RGBA) frame. Drops frames cleanly under backpressure.
 * @param {{ width: number, height: number, data: Buffer | Uint8Array }} frame
 */
function sendFrame(frame) {
  if (!isRunning() || !worker?.stdin?.writable) {
    return { ok: false, error: lastError || "virtual cam not running" };
  }

  if (draining) {
    droppedFrames += 1;
    return { ok: true, dropped: true, frames: frameCount };
  }

  const width = frame.width;
  const height = frame.height;
  const raw = Buffer.isBuffer(frame.data)
    ? frame.data
    : Buffer.from(frame.data.buffer, frame.data.byteOffset, frame.data.byteLength);

  const data = ensureRgb24(width, height, raw);
  const stride = width * 3;
  const header = Buffer.alloc(16);
  header.writeUInt32LE(width, 0);
  header.writeUInt32LE(height, 4);
  header.writeUInt32LE(stride, 8);
  header.writeUInt32LE(data.length, 12);

  try {
    worker.stdin.write(header);
    const ok = worker.stdin.write(data);
    if (!ok) draining = true;
    frameCount += 1;
    return { ok: true, frames: frameCount };
  } catch (e) {
    lastError = e.message || String(e);
    return { ok: false, error: lastError };
  }
}

module.exports = {
  start,
  stop,
  sendFrame,
  status,
  isRunning,
};

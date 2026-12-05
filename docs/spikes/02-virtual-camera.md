# Spike 02 — Virtual camera for OBS / WhatsApp / Telegram

## Goal

Let the operator’s face-swapped stream appear as a **system camera** so OBS, WhatsApp Desktop, Telegram Desktop, Zoom, etc. can select it.

## Constraints

- Vidu gives us a rendered video track via AliRTC (`render_uid`), not a virtual camera driver.
- Pure browser cannot register a system-wide virtual camera (security model).
- Best production path: small **desktop companion** (Electron or Tauri) that:
  1. Receives / captures the rendered MediaStream
  2. Publishes it via OBS Virtual Camera, `obs-virtualcam`, `pyvirtualcam`, or platform-native APIs

## Paths

### A. Browser-only (ship now)
- User screen-shares the studio tab into OBS.
- Or use browser “cast tab” tricks.
- Acceptable for early validation; not great UX.

### B. Capture + virtual cam (recommended)
1. In the studio, after the rendered `<video>` is playing, call `videoEl.captureStream()` → `MediaStream`.
2. Desktop agent receives that stream (WebRTC data channel, localhost WebSocket, or native bridge).
3. Agent feeds frames into:
   - **Windows/macOS**: OBS Virtual Camera, ManyCam, or custom DirectShow/AVFoundation plugin
   - **Linux**: `v4l2loopback` + `ffmpeg` / `pyvirtualcam`

### C. Electron companion (target for power users)
- Package a minimal Electron app “reengn Cam”.
- It opens a privileged window or headless process that holds the virtual camera.
- Studio page detects the companion via `localhost` handshake and routes the stream.

## Browser harness in this repo

- `src/lib/virtual-camera.ts` — capture rendered video as MediaStream + diagnostics
- Studio UI button **“Start virtual camera path”** that:
  - Captures the stream
  - Shows track stats
  - Copies a “ready for OBS / companion” status
  - Documents next steps

## Test plan

1. Get a live rendered `<video>` (official Vidu Node quickstart or our studio).
2. Call `captureStream()` — confirm frames and resolution.
3. Pipe into OBS via browser source / window capture (baseline).
4. On one OS, try `v4l2loopback` or OBS Virtual Camera with a small Node/Python bridge.
5. Open WhatsApp Desktop / Telegram Desktop and select the virtual device.
6. Record latency and any dropouts.

## Result

_Date:_  
_Browser captureStream works:_ yes / no  
_Virtual cam on (OS):_  
_Works in OBS:_  
_Works in WhatsApp Desktop:_  
_Works in Telegram Desktop:_  
_Latency notes:_  
_Chosen production path:_  

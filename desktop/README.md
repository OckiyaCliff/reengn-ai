# reengn Desktop + Native Virtual Camera

Electron shell around the web studio with a **native virtual camera pipeline** that does **not** require running OBS Studio.

## How it works

```
Studio <video> (face-swap)
    → canvas RGB frames (renderer)
    → IPC → Electron main
    → Python worker (pyvirtualcam)
    → System virtual camera device
    → WhatsApp / Telegram / Zoom / Meet
```

OBS Studio **app** is optional. On Windows/macOS you only need the virtual camera **driver** once (often installed with OBS, then you can quit OBS forever). On Linux use `v4l2loopback`.

## Setup (one-time)

### 1. Python deps
```bash
pip install -r native/virtualcam/requirements.txt
# or: pip install pyvirtualcam numpy
```

### 2. System driver
| OS | Driver |
|----|--------|
| Windows | OBS Virtual Camera driver (install OBS once, or `regsvr32` `obs-virtualsource.dll`) |
| macOS | OBS Virtual Camera plugin (install OBS once, enable Virtual Camera once) |
| Linux | `sudo modprobe v4l2loopback exclusive_caps=1 card_label="reengn Cam"` |

Scripts: `scripts/setup-linux-vcam.sh`, `setup-windows-vcam.ps1`, `setup-macos-vcam.sh`

## Run

```bash
# Terminal 1
cd .. && npm run dev

# Terminal 2
cd desktop && npm start
```

1. Go Live in studio  
2. Click **Virtual camera path** (starts native feed when inside Electron)  
   or open companion → **Start virtual camera**  
3. In WhatsApp/Telegram/Zoom choose **OBS Virtual Camera** or **reengn Cam**

## API (preload)

```js
window.reengnDesktop.virtualCam.start({ width, height, fps })
window.reengnDesktop.virtualCam.sendFrame({ width, height, data: ArrayBuffer })
window.reengnDesktop.virtualCam.stop()
window.reengnDesktop.virtualCam.status()
```

## Honest limits

- Creating a **signed kernel camera driver from scratch** is a separate product (months + code signing).
- This integration owns the **frame path** end-to-end and only depends on the standard virtual-cam device each OS already uses.
- Fully proprietary "reengn Cam.sys" / Camera Extension would be a later milestone.

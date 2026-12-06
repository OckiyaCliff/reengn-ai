#!/usr/bin/env bash
# One-time Linux virtual camera (no OBS)
set -euo pipefail
if ! lsmod | grep -q v4l2loopback; then
  echo "Loading v4l2loopback…"
  sudo modprobe v4l2loopback exclusive_caps=1 video_nr=10 card_label="reengn Cam" || {
    echo "Install first: sudo apt install v4l2loopback-dkms"
    exit 1
  }
fi
python3 -m pip install --user -r "$(dirname "$0")/../native/virtualcam/requirements.txt"
echo "OK — device should appear as 'reengn Cam' (/dev/video10)"

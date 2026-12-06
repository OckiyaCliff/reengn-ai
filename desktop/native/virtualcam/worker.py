#!/usr/bin/env python3
"""
reengn native virtual camera worker.

Reads length-prefixed RGB24 frames from stdin and pushes them to a
system virtual camera via pyvirtualcam (no OBS Studio UI required).

Protocol (binary, little-endian):
  uint32 width | uint32 height | uint32 stride | uint32 nbytes | nbytes RGB

Drivers (install once):
  Windows: OBS Virtual Camera driver only (or full OBS install)
  macOS:   OBS Virtual Camera plugin
  Linux:   sudo modprobe v4l2loopback devices=1 video_nr=10 card_label="reengn Cam"
"""

from __future__ import annotations

import argparse
import struct
import sys
import time


def read_exact(stream, n: int) -> bytes:
    buf = bytearray()
    while len(buf) < n:
        chunk = stream.read(n - len(buf))
        if not chunk:
            raise EOFError("stdin closed")
        buf.extend(chunk)
    return bytes(buf)


def main() -> int:
    parser = argparse.ArgumentParser(description="reengn virtualcam worker")
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--height", type=int, default=720)
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--device", type=str, default=None, help="optional device name")
    args = parser.parse_args()

    try:
        import numpy as np
        import pyvirtualcam
    except ImportError:
        sys.stderr.write(
            "ERROR: pyvirtualcam (and numpy) required.\n"
            "  pip install pyvirtualcam numpy\n"
        )
        return 2

    backend_kwargs = {}
    if args.device:
        backend_kwargs["device"] = args.device

    try:
        cam = pyvirtualcam.Camera(
            width=args.width,
            height=args.height,
            fps=args.fps,
            fmt=pyvirtualcam.PixelFormat.RGB,
            **backend_kwargs,
        )
    except Exception as e:
        sys.stderr.write(f"ERROR: failed to open virtual camera: {e}\n")
        sys.stderr.write(
            "Install the platform driver first "
            "(OBS Virtual Cam on Win/Mac, v4l2loopback on Linux).\n"
        )
        return 3

    sys.stderr.write(f"OK device={cam.device} {args.width}x{args.height}@{args.fps}\n")
    sys.stderr.flush()

    stdin = sys.stdin.buffer
    frames = 0
    t0 = time.time()

    try:
        with cam:
            while True:
                header = read_exact(stdin, 16)
                width, height, _stride, nbytes = struct.unpack("<IIII", header)
                payload = read_exact(stdin, nbytes)

                if width != args.width or height != args.height:
                    # Resize is caller's job; skip mismatched frames
                    continue

                frame = np.frombuffer(payload, dtype=np.uint8)
                expected = args.width * args.height * 3
                if frame.size < expected:
                    continue
                frame = frame[:expected].reshape((args.height, args.width, 3))
                cam.send(frame)
                cam.sleep_until_next_frame()
                frames += 1
                if frames % 100 == 0:
                    elapsed = max(time.time() - t0, 1e-6)
                    sys.stderr.write(f"frames={frames} fps={frames / elapsed:.1f}\n")
                    sys.stderr.flush()
    except EOFError:
        sys.stderr.write("stdin EOF — stopping\n")
        return 0
    except KeyboardInterrupt:
        return 0
    except Exception as e:
        sys.stderr.write(f"ERROR: {e}\n")
        return 1


if __name__ == "__main__":
    sys.exit(main())

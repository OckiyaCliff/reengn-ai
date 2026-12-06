/**
 * AliRTC join/publish/subscribe for Vidu Editing sessions.
 *
 * Vidu returns rtc.token + rtc.user_id. Per vidu-s-api skill (SDK 7.x):
 *   joinChannel(rtc.token, rtc.user_id)
 * then publish local video and attach remote view for render_uid.
 *
 * Package: aliyun-rtc-sdk (add to package.json / npm install).
 */

export type RtcSession = {
  leave: () => Promise<void>;
  setMuted: (muted: boolean) => Promise<void>;
};

export type RtcJoinParams = {
  token: string;
  userId: string;
  renderUid: string;
  localVideoEl: HTMLVideoElement;
  remoteVideoEl: HTMLVideoElement;
  onLog?: (line: string) => void;
};

export async function joinViduRtc(params: RtcJoinParams): Promise<RtcSession> {
  const log = (m: string) => params.onLog?.(m);

  // Dynamic import so the app still builds if the package is not installed yet
  let AliRtcEngine: any;
  try {
    const mod = await import("aliyun-rtc-sdk");
    AliRtcEngine = mod.default ?? mod.AliRtcEngine ?? mod;
  } catch {
    throw new Error(
      "aliyun-rtc-sdk is not installed. Run: npm install aliyun-rtc-sdk"
    );
  }

  const engine =
    typeof AliRtcEngine.getInstance === "function"
      ? AliRtcEngine.getInstance()
      : new AliRtcEngine();

  // Local preview
  try {
    if (typeof engine.startPreview === "function") {
      await engine.startPreview(params.localVideoEl);
    } else if (typeof engine.setLocalViewConfig === "function") {
      await engine.setLocalViewConfig(params.localVideoEl, 1);
    }
  } catch (e: any) {
    log(`local preview: ${e?.message ?? e}`);
  }

  // Join — Vidu base64 token path (SDK 7.1.9 style)
  log(`joining RTC as ${params.userId}`);
  if (typeof engine.joinChannel === "function") {
    // Prefer single-arg token form when token looks like base64 credential
    try {
      await engine.joinChannel(params.token, params.userId);
    } catch {
      // Fallback: object form used by some SDK versions
      await engine.joinChannel(
        { token: params.token, userId: params.userId },
        params.userId
      );
    }
  } else {
    throw new Error("AliRtcEngine.joinChannel not available");
  }

  // Publish camera
  try {
    if (typeof engine.publishLocalVideoStream === "function") {
      await engine.publishLocalVideoStream(true);
    }
    if (typeof engine.publishLocalAudioStream === "function") {
      await engine.publishLocalAudioStream(true);
    } else if (typeof engine.muteLocalMic === "function") {
      await engine.muteLocalMic(false);
    }
  } catch (e: any) {
    log(`publish: ${e?.message ?? e}`);
  }

  // Subscribe to rendered output
  try {
    if (typeof engine.setDefaultSubscribeAllRemoteVideoStreams === "function") {
      await engine.setDefaultSubscribeAllRemoteVideoStreams(true);
    }
    if (typeof engine.subscribeRemoteVideoStream === "function") {
      await engine.subscribeRemoteVideoStream(params.renderUid, true);
    }
    if (typeof engine.setRemoteViewConfig === "function") {
      await engine.setRemoteViewConfig(params.remoteVideoEl, params.renderUid, 1);
    }
  } catch (e: any) {
    log(`subscribe render_uid: ${e?.message ?? e}`);
  }

  // Some SDK versions fire videoSubscribeStateChanged — listen if present
  try {
    engine.on?.("videoSubscribeStateChanged", (userId: string, state: number) => {
      if (userId === params.renderUid && state === 3) {
        log("render stream subscribed");
        engine.setRemoteViewConfig?.(params.remoteVideoEl, params.renderUid, 1);
      }
    });
  } catch {
    /* optional */
  }

  return {
    leave: async () => {
      try {
        await engine.publishLocalVideoStream?.(false);
        await engine.publishLocalAudioStream?.(false);
        await engine.leaveChannel?.();
        await engine.stopPreview?.();
        await engine.destroy?.();
      } catch {
        /* ignore */
      }
    },
    setMuted: async (muted: boolean) => {
      try {
        if (typeof engine.muteLocalMic === "function") {
          await engine.muteLocalMic(muted);
        } else if (typeof engine.publishLocalAudioStream === "function") {
          await engine.publishLocalAudioStream(!muted);
        }
      } catch {
        /* ignore */
      }
    },
  };
}

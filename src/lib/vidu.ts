/**
 * Vidu S2 Realtime Editing client (server-only)
 *
 * POST https://api.vidu.com/live/s_editing/realtime
 * Authorization: vda_<key>
 *
 * Never expose VIDU_API_KEY to the browser.
 */

const VIDU_API_BASE = process.env.VIDU_API_BASE ?? "https://api.vidu.com";
const VIDU_API_KEY = process.env.VIDU_API_KEY;

export type ViduLiveInfo = {
  id: string;
  stream_url?: string;
  status?: string;
  call_mode?: string;
  model?: string;
  resolution?: string;
  [key: string]: unknown;
};

export type ViduCreateResponse = {
  live: string | ViduLiveInfo;
  liveId: string;
  client_secret: string;
  rtc: {
    token: string;
    user_id: string;
  };
  render_uid: string;
};

export function extractViduLiveId(raw: {
  live?: string | { id?: unknown } | null;
  live_id?: unknown;
  id?: unknown;
}): string {
  if (typeof raw?.live === "string" && raw.live.trim()) {
    return raw.live.trim();
  }
  if (raw?.live && typeof raw.live === "object" && typeof raw.live.id === "string" && raw.live.id.trim()) {
    return raw.live.id.trim();
  }
  if (typeof raw?.live_id === "string" && raw.live_id.trim()) {
    return raw.live_id.trim();
  }
  if (typeof raw?.id === "string" && raw.id.trim()) {
    return raw.id.trim();
  }
  return "";
}

export type ViduError = {
  code: string;
  message: string;
};

export async function createRealtimeSession(params: {
  imageUrl: string; // public presigned URL
  editingType?: string;
  resolution?: "540p" | "720p" | "1080p" | "2K";
}): Promise<ViduCreateResponse> {
  if (!VIDU_API_KEY) {
    throw new Error("VIDU_API_KEY is not configured");
  }

  const res = await fetch(`${VIDU_API_BASE}/live/s_editing/realtime`, {
    method: "POST",
    headers: {
      Authorization: `Token ${VIDU_API_KEY.startsWith("Token ") ? VIDU_API_KEY.slice(6) : VIDU_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      image_url: params.imageUrl,
      editing_type: params.editingType ?? "subject_replacement",
      resolution: params.resolution ?? "540p",
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Vidu create failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as Omit<ViduCreateResponse, "liveId"> & {
    live_id?: string;
    id?: string;
  };
  const liveId = extractViduLiveId(data);
  if (!liveId) {
    throw new Error("Vidu response missing live.id");
  }

  return {
    ...data,
    liveId,
  };
}

/**
 * Fetch current Vidu live session metadata (best-effort) to surface close_reason on errors.
 */
export async function getRealtimeSessionStatus(liveId: string): Promise<{
  status?: string;
  close_reason?: string;
} | null> {
  if (!VIDU_API_KEY || !liveId) return null;
  const authHeader = `Token ${
    VIDU_API_KEY.startsWith("Token ") ? VIDU_API_KEY.slice(6) : VIDU_API_KEY
  }`;
  const urls = [
    `${VIDU_API_BASE}/live/v1/lives/${encodeURIComponent(liveId)}`,
    `${VIDU_API_BASE}/live/s_editing/realtime/${encodeURIComponent(liveId)}`,
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { Authorization: authHeader },
      });
      if (!res.ok) continue;
      const json = (await res.json()) as any;
      const live = json?.live ?? json;
      if (live && typeof live === "object") {
        return {
          status: typeof live.status === "string" ? live.status : undefined,
          close_reason:
            typeof live.close_reason === "string" && live.close_reason
              ? live.close_reason
              : undefined,
        };
      }
    } catch {
      /* try next shape */
    }
  }
  return null;
}

/**
 * Hangup / end a live session on Vidu side.
 * Idempotent — safe to call multiple times.
 */
export async function endRealtimeSession(liveId: string): Promise<void> {
  if (!VIDU_API_KEY) return;

  // Endpoint shape may vary — confirm against current Vidu docs during spike
  const res = await fetch(`${VIDU_API_BASE}/live/s_editing/realtime/${liveId}/end`, {
    method: "POST",
    headers: {
      Authorization: `Token ${VIDU_API_KEY.startsWith("Token ") ? VIDU_API_KEY.slice(6) : VIDU_API_KEY}`,
    },
  });

  if (!res.ok && res.status !== 404) {
    console.error(`Vidu end failed for ${liveId}: ${res.status}`);
  }
}

/**
 * Map common Vidu error codes to user-facing actions.
 */
export function mapViduError(code: string): {
  userMessage: string;
  shouldRefund: boolean;
  hardStop: boolean;
} {
  switch (code) {
    case "CreditInsufficient":
      return {
        userMessage: "Insufficient credits. Please top up to continue.",
        shouldRefund: false,
        hardStop: true,
      };
    case "NOT_READY":
      return {
        userMessage: "Service is warming up. Please try again in a moment.",
        shouldRefund: true,
        hardStop: true,
      };
    case "429":
      return {
        userMessage: "All slots are currently in use. You have been placed in a short queue.",
        shouldRefund: false,
        hardStop: false,
      };
    default:
      return {
        userMessage: "Something went wrong with the video service. You will not be charged for this attempt.",
        shouldRefund: true,
        hardStop: true,
      };
  }
}

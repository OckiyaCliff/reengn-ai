# Spike 01 — Guest AliRTC join (blocking)

## Goal

Determine whether a **second participant** (guest) can join the same AliRTC channel that Vidu returns for an S2-Editing session, so the guest sees the face-swapped stream and the operator hears the guest.

## Why blocking

If guests cannot join the channel, the product must ship a fallback (video-only + “talk on WhatsApp”, or a separate audio WebRTC stack). That decision changes the whole guest UX and the M2 scope.

## How Vidu returns RTC

```
POST /live/s_editing/realtime
→ {
  live, client_secret,
  rtc: { token, user_id },
  render_uid
}
```

Browser (operator):
1. Open control WS with `client_secret`
2. Send `type:1` init → await `conn_init_ack.success`
3. AliRTC `joinChannel` with the returned token + `user_id`
4. Publish local camera
5. Subscribe to `render_uid` for the edited video

## Test matrix

| # | Action | Expected if multi-user works | Expected if single-user only |
|---|--------|------------------------------|------------------------------|
| 1 | Operator creates session, joins RTC | OK | OK |
| 2 | Guest calls join with **same channel**, **new distinct user_id**, and either the same token or a second token | Guest receives remote streams, can publish audio | Join fails / 403 / no media |
| 3 | Guest subscribes only to `render_uid` | Sees face-swap, does not see operator raw cam | — |
| 4 | Operator mutes own mic, guest speaks | Operator hears guest | — |

## Fallback ladder (from PRD §12)

1. Request a second-token / multi-party path from Vidu support
2. Use Alibaba RTC app credentials for a co-tenant channel (if allowed)
3. Separate audio-only WebRTC (coturn) + video still via AliRTC for operator only
4. Ship v1 as **video-only guest view** + “continue audio on WhatsApp/Telegram”

## Harness in this repo

- `POST /api/guest/join` — validates signed room token, returns whatever RTC credentials we can give the guest
- Guest page `(guest)/[token]` — Join button that attempts AliRTC join
- Studio shows a “Copy guest link” control once a session is live

## How to run the spike

1. Get a real Vidu key and run the official Node quickstart once to confirm baseline.
2. Create a session via `/api/session/create`.
3. From a second browser / incognito, open the guest link.
4. Observe AliRTC join logs and whether the guest receives the `render_uid` track.
5. Record result in this file under **Result** below.

## Result

_Date:_  
_Outcome:_ (works / single-user only / other)  
_Notes:_  
_Fallback chosen:_  

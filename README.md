# reengn — Realtime Face-Swap Studio

Production domain: **https://reengn.online**

Self-serve SaaS for live video calls with AI face replacement (Vidu S2).

## Pricing

- **Vidu cost** (default): `$0.30/min` (`VIDU_COST_CENTS_PER_MIN=30`)
- **Markup**: **+50%** (`PRICE_MARKUP=0.5`) → **sell `$0.45/min`**
- Pack list prices are the original PRD amounts **+50%**
- Override sell rate with `CREDIT_PRICE_CENTS` / `NEXT_PUBLIC_CREDIT_PRICE_CENTS`

## Quick start

```bash
pnpm install
cp .env.example .env   # VIDU_API_KEY, DATABASE_URL, NEXTAUTH_SECRET, CRON_SECRET
pnpm neon deploy --env .env
pnpm db:push
pnpm db:seed
pnpm dev
```

## Implemented (no mock on critical path)

| Area | Status |
|------|--------|
| Auth + Google OAuth + ledger wallet | Yes |
| Identity upload + face check + Neon Object Storage (`uploads`) | Yes |
| Session create (real image_url, RTC persist) | Yes |
| Control WS + billing on `conn_init_ack` | Yes |
| AliRTC join/publish/subscribe | Yes (`aliyun-rtc-sdk`) |
| Heartbeat + **Neon Function Trigger watchdog** | Yes (`watchdog.ts`, `* * * * *`) |
| Hangup + ledger consume + room revoke | Yes |
| Payments abstraction (Stripe/Paystack/Flutterwave) | Yes + webhook signatures |
| Admin live board + Neon Realtime + kill + users + margin | Yes |
| Guest join + RTC attempt (Spike 01) | Harness live |
| Virtual camera captureStream | Browser path |

## Watchdog Cron (Neon Function Trigger)

`neon.ts` runs `watchdog.ts` every minute (`* * * * *`) via a Neon scheduled Function Trigger (`session-watchdog`) against Lakebase Postgres directly.

## Spikes

- `docs/spikes/01-guest-rtc.md` — record multi-user RTC result
- `docs/spikes/02-virtual-camera.md` — OBS / WhatsApp path

## Stack

Next.js App Router · Prisma · NextAuth · Neon (Postgres, Object Storage, Functions, Realtime, Auth) · Stripe/Paystack/Flutterwave · Vidu S2 · AliRTC
# reengn-ai

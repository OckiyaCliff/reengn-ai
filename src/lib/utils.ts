import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { NextRequest } from "next/server";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getAppOrigin(req?: NextRequest): string {
  if (req) {
    const forwardedHost = req.headers.get("x-forwarded-host");
    const forwardedProto = req.headers.get("x-forwarded-proto") ?? "https";
    if (forwardedHost && !forwardedHost.startsWith("localhost")) {
      return `${forwardedProto}://${forwardedHost}`.replace(/\/$/, "");
    }
    if (req.nextUrl?.origin) {
      return req.nextUrl.origin.replace(/\/$/, "");
    }
  }
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.NEXTAUTH_URL ??
    "https://reengn.online"
  ).replace(/\/$/, "");
}

/** Credits are stored as hundredths (1 credit = 100 units) */
export function creditsToDisplay(hundredths: number): string {
  return (hundredths / 100).toFixed(2);
}

export function minutesToCredits(minutes: number): number {
  return Math.round(minutes * 100);
}

export function secondsToBilledMinutes(seconds: number): number {
  // Round up to nearest second then convert; PRD: never fractional seconds in UI
  return Math.ceil(seconds / 60);
}

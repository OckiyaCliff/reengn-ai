import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://reengn.online";

export const viewport: Viewport = {
  themeColor: "#060608",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "reengn — Realtime Face-Swap Studio",
    template: "%s · reengn",
  },
  description:
    "Take live video calls as any identity. Self-serve minutes, encrypted guest links, transparent per-minute billing.",
  applicationName: "reengn",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "reengn",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "reengn",
    title: "reengn — Realtime Face-Swap Studio",
    description:
      "Take live video calls as any identity. Self-serve minutes, encrypted guest links, transparent per-minute billing.",
  },
  twitter: {
    card: "summary_large_image",
    title: "reengn — Realtime Face-Swap Studio",
    description:
      "Take live video calls as any identity. Self-serve minutes, encrypted guest links, transparent per-minute billing.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-zinc-950 text-zinc-100">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

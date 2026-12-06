import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "reengn — Realtime Face-Swap Studio",
    short_name: "reengn",
    description:
      "Take live video calls as any identity. Encrypted guest links and transparent per-minute billing.",
    start_url: "/studio",
    display: "standalone",
    background_color: "#060608",
    theme_color: "#060608",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}

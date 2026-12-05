import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.reengn.online" }],
        destination: "https://reengn.online/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

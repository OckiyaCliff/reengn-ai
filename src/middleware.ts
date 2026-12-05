export { default } from "next-auth/middleware";

export const config = {
  matcher: [
    "/studio/:path*",
    "/identities/:path*",
    "/wallet/:path*",
    "/settings/:path*",
    "/admin/:path*",
  ],
};

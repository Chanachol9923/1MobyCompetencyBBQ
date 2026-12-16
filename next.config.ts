import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // a second server on this machine needs a build folder of its own, or the two
  // overwrite each other's and pages start answering 404
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: { remotePatterns: [{ protocol: "https", hostname: "**" }] },
  // the transcription runner shells out to ffmpeg: keep the package unbundled
  // (it finds its binary next to itself) and ship that binary with the route
  // PDFs are read with unpdf (pdf.js) and their pages drawn with @napi-rs/canvas,
  // a native module: both unbundled too, the canvas with its Linux binary
  serverExternalPackages: ["ffmpeg-static", "@napi-rs/canvas", "unpdf"],
  outputFileTracingIncludes: {
    "/api/transcripts/run": [
      "./node_modules/ffmpeg-static/ffmpeg*",
      "./node_modules/@napi-rs/canvas/**",
      "./node_modules/@napi-rs/canvas-linux-x64-gnu/**",
    ],
  },
  // The Achievements page lives at /badges. Notifications already sent, and
  // bookmarks, point at the old address. Do not swap the two: browsers remember
  // a permanent redirect, so anyone who followed this one would go in circles.
  redirects: async () => [
    { source: "/achievements", destination: "/badges", permanent: true },
    // an administrator looks after badges under rewards
    { source: "/admin/achievements", destination: "/admin/reward?tab=badges", permanent: false },
    { source: "/admin/badges", destination: "/admin/reward?tab=badges", permanent: false },
    // announcements are read in the bell; old links and bookmarks land at home
    { source: "/announcements/:path*", destination: "/", permanent: false },
  ],
  experimental: {
    // Keep pages the browser has just shown for a short while, so going back
    // to one is instant instead of another round trip. Every server action
    // that changes data revalidates, which clears this cache straight away.
    staleTimes: { dynamic: 30, static: 180 },
  },
};

export default nextConfig;

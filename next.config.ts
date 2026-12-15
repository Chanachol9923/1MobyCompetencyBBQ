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
  // the page was called Achievements until December 2026; notifications already
  // sent, and bookmarks, still point there
  redirects: async () => [
    { source: "/achievements", destination: "/badges", permanent: true },
    { source: "/admin/achievements", destination: "/admin/badges", permanent: true },
  ],
  experimental: {
    // Keep pages the browser has just shown for a short while, so going back
    // to one is instant instead of another round trip. Every server action
    // that changes data revalidates, which clears this cache straight away.
    staleTimes: { dynamic: 30, static: 180 },
  },
};

export default nextConfig;

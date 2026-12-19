import type { NextConfig } from "next";

/* The Python API runs as a separate process (`uv run labloop-server`). Proxying it
 * under /api keeps it same-origin from the browser's point of view, so the server
 * needs no CORS header -- it has no authentication, and granting any page on the
 * internet the right to drive a local run is not a convenience worth having. */
const API = process.env.LABLOOP_API ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  // Tailwind v4 is loaded through Turbopack rather than a PostCSS config.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API}/api/:path*` }];
  },
};

export default nextConfig;

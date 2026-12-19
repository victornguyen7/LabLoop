import type { NextConfig } from "next";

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
};

export default nextConfig;

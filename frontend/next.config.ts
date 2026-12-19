import type { NextConfig } from "next";

/* A static export. The model is not on a server -- it runs in the visitor's own
 * tab under Pyodide (see lib/api.ts), so the published site is plain files and
 * nobody's experiment data leaves their browser.
 *
 * basePath is empty for local development and "/LabLoop" on GitHub Pages, where
 * the site is served from a sub-path. It is inlined at build time. */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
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

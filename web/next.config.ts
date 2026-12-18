import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// `next build` always produces plain static files in out/, served by FastAPI locally or
// by GitHub Pages. During `next dev` the API runs on its own on port 8000.
const config: NextConfig = isDev
  ? {
      rewrites: async () => [{ source: "/api/:path*", destination: "http://localhost:8000/api/:path*" }],
    }
  : {
      output: "export",
      basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
    };

export default config;

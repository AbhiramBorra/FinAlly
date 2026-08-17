import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native modules and PDF.js worker assets must resolve from node_modules at runtime.
  serverExternalPackages: ["better-sqlite3", "pdf-parse", "pdfjs-dist"],
};

export default nextConfig;

import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El indicador de desarrollo aparecía en todas las grabaciones.
  devIndicators: false,
  // `@poc/shared` se distribuye como TypeScript sin compilar: Next lo transpila.
  transpilePackages: ["@poc/shared"],
  turbopack: {
    // Raiz del monorepo, para que Turbopack no se confunda con lockfiles vecinos.
    root: path.join(__dirname, "..", ".."),
  },
};

export default nextConfig;

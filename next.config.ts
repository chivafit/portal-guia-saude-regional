import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // Momento do build: o app só troca os dados do pacote por dados do site mais novos que isto.
  env: { NEXT_PUBLIC_BUILD_TIME: new Date().toISOString() },
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;

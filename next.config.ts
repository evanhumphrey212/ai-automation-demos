import type { NextConfig } from "next";

const config: NextConfig = {
  // Prompts and eval data are read from disk at runtime by server code.
  outputFileTracingIncludes: {
    "/api/**": ["./prompts/**", "./evals/data/**"],
    "/**": ["./evals/results/**"],
  },
  serverExternalPackages: ["unpdf"],
};

export default config;

import type { NextConfig } from "next"

const config: NextConfig = {
  devIndicators: false,
  outputFileTracingIncludes: { "/*": ["./node_modules/pdfmake/build/fonts/Roboto/*.ttf"] },
  serverExternalPackages: ["pdfmake"],
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
}
export default config

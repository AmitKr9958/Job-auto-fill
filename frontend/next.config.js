/** @type {import('next').NextConfig} */
const path = require("path");
const { PHASE_PRODUCTION_BUILD } = require("next/constants");

function validateApiUrl(raw, { requireProdUrl, allowLocalHttp }) {
  const value = (raw || "").trim().replace(/\/+$/, "");
  if (!value) {
    if (requireProdUrl) {
      throw new Error(
        "Build aborted: NEXT_PUBLIC_API_URL must be configured for production builds (never falls back to localhost)."
      );
    }
    return "";
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid NEXT_PUBLIC_API_URL: "${value}" is not a valid URL.`);
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Invalid NEXT_PUBLIC_API_URL: credentials, query strings, and hashes are forbidden.");
  }
  const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback && allowLocalHttp)) {
    throw new Error(
      `Invalid NEXT_PUBLIC_API_URL "${value}": HTTPS is required (local HTTP allowed only with ALLOW_INSECURE_LOCAL_API=true in dev/local E2E).`
    );
  }
  if (requireProdUrl && isLoopback && !allowLocalHttp) {
    throw new Error(
      `Build aborted: production build cannot target loopback NEXT_PUBLIC_API_URL ("${value}").`
    );
  }
  if (parsed.pathname && parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new Error(
      `Invalid NEXT_PUBLIC_API_URL "${value}": use the backend root origin without a path suffix (no /api/v1).`
    );
  }
  return parsed.origin;
}

module.exports = (phase) => {
  const isBuild = phase === PHASE_PRODUCTION_BUILD;
  const isProd = process.env.NODE_ENV === "production" || isBuild;
  const allowLocalHttp = !isProd || process.env.ALLOW_INSECURE_LOCAL_API === "true";

  const apiOrigin = validateApiUrl(process.env.NEXT_PUBLIC_API_URL, {
    requireProdUrl: isBuild,
    allowLocalHttp,
  });

  const connectSources = Array.from(
    new Set(
      [
        "'self'",
        apiOrigin,
        // Local Ollama companion runs strictly on loopback port 11435 when opted in by the user.
        "http://127.0.0.1:11435",
        "http://localhost:11435",
        ...(!isProd ? ["http://localhost:8000", "http://127.0.0.1:8000"] : []),
      ].filter(Boolean),
    ),
  ).join(" ");

  const contentSecurityPolicy = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'unsafe-inline'",
    `connect-src ${connectSources}`,
    "worker-src 'self' blob:",
  ].join("; ");

  return {
    poweredByHeader: false,
    turbopack: {
      root: path.resolve(__dirname),
    },
    async headers() {
      const securityHeaders = [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "geolocation=(), microphone=(), camera=()",
        },
        ...(isProd
          ? [
              {
                key: "Strict-Transport-Security",
                value: "max-age=63072000; includeSubDomains; preload",
              },
            ]
          : []),
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
      ];
      return [
        {
          source: "/:path*",
          headers: securityHeaders,
        },
      ];
    },
  };
};

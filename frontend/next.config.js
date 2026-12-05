/** @type {import('next').NextConfig} */
const path = require("path");

const configuredApi = (process.env.NEXT_PUBLIC_API_URL || "").trim();
let apiOrigin = "";
try {
  apiOrigin = configuredApi ? new URL(configuredApi).origin : "";
} catch {
  apiOrigin = "";
}

const isProd = process.env.NODE_ENV === "production";

const connectSources = Array.from(
  new Set(
    [
      "'self'",
      apiOrigin,
      // Loopback backends are used for local development and for local
      // staging runs. They are not remote origins, so they must stay allowed
      // in production builds too; excluding them made every API call fail
      // with a CSP violation when NEXT_PUBLIC_API_URL was unset.
      "http://localhost:8000",
      "http://127.0.0.1:8000",
      "http://localhost:11435",
      "http://127.0.0.1:11435",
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
  // Next.js emits inline hydration bootstrap scripts. A nonce-based CSP needs
  // request middleware and is the next hardening step.
  "script-src 'self' 'unsafe-inline'",
  `connect-src ${connectSources}`,
  "worker-src 'self' blob:",
].join("; ");

const nextConfig = {
  poweredByHeader: false,
  turbopack: {
    // Pin Turbopack's module resolution to this app. The repository root is an
    // npm-workspaces monorepo that also has a (Tailwind v3) node_modules tree;
    // without this, Next resolves `tailwindcss` from the parent and pulls the
    // Node-only v3 build into the browser bundle.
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

module.exports = nextConfig;

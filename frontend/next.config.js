/** @type {import('next').NextConfig} */
const path = require("path");

const nextConfig = {
  output: "standalone",
  turbopack: {
    // Pin Turbopack's module resolution to this app. The repository root is an
    // npm-workspaces monorepo that also has a (Tailwind v3) node_modules tree;
    // without this, Next resolves `tailwindcss` from the parent and pulls the
    // Node-only v3 build into the browser bundle.
    root: path.resolve(__dirname),
  },
};

module.exports = nextConfig;

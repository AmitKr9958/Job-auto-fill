#!/usr/bin/env python3
"""Local HTTP server for synthetic career website test fixtures.

Serves the fixture files on localhost so Playwright can navigate to them
using http:// URLs (required for some APIs like service workers and
localStorage in certain browsers).
"""
import http.server
import socketserver
import os
import sys

FIXTURES_DIR = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "fixtures"
)

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=FIXTURES_DIR, **kwargs)

if __name__ == "__main__":
    os.chdir(FIXTURES_DIR)
    with socketserver.TCPServer(("", PORT), Handler) as httpd:
        print(f"  ✓ Synthetic fixtures server running on http://127.0.0.1:{PORT}/")
        print(f"  ✓ Serving from: {FIXTURES_DIR}")
        print("  ✓ Press Ctrl+C to stop")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n  ✓ Server stopped")
            sys.exit(0)

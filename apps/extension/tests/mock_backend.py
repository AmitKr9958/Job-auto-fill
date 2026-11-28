#!/usr/bin/env python3
"""Mock backend for extension sync tests. Never contacts real employers."""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer

JOBS = [
    {
        "url": "http://127.0.0.1:8765/greenhouse.html",
        "title": "Senior Power BI Developer",
        "company": "Acme Analytics",
        "location": "Delhi NCR",
        "salary": "1800000",
        "description": "Power BI, DAX, SQL, Microsoft Fabric",
        "source": "mock-backend",
        "detectedAt": "2026-11-27T00:00:00.000Z",
    },
    {
        "url": "http://127.0.0.1:8765/lever.html",
        "title": "Lead Power BI Developer",
        "company": "Northwind",
        "location": "Gurugram",
        "salary": "2200000",
        "description": "Power BI, DAX, Azure",
        "source": "mock-backend",
        "detectedAt": "2026-11-27T00:00:00.000Z",
    },
]


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/api/v1/jobs"):
            body = json.dumps(JOBS).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif self.path == "/health":
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"ok")
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 8766), Handler).serve_forever()

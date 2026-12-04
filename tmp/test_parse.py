"""Synthetic resume-parser smoke probe (no personal data)."""

import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

from backend.app.services.resume import parse_resume

CONTENT = """Taylor Example
taylor@example.test
+1 202 555 0147
BI Analyst | Data Visualization

SUMMARY
Synthetic candidate with four years of analytics experience.

EXPERIENCE
Example Analytics - BI Analyst
2022-06 - Present

EDUCATION
Example University - B.Sc Statistics
2018-2021
"""

with tempfile.NamedTemporaryFile(mode="w", suffix=".txt", delete=False) as handle:
    handle.write(CONTENT)
    path = handle.name

try:
    result = parse_resume(path, "txt")
    print("=== Parse result ===")
    for key, value in result.items():
        print(f"{key}: {str(value)[:150]}")
finally:
    os.unlink(path)

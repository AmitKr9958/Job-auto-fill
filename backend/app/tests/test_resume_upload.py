"""Acceptance tests for resume upload + parsing (PDF / DOCX / TXT).

Uses real generated documents — no mocked parser — so a missing dependency
(pdfplumber / pypdf / python-docx) fails the suite instead of shipping broken.
"""
from __future__ import annotations

import io
import zlib

import pytest


def _register(client, email: str):
    r = client.post("/api/v1/auth/register", json={
        "email": email, "password": "StrongPass123!", "full_name": "Upload Test",
    })
    assert r.status_code in (200, 201), r.text
    r = client.post("/api/v1/auth/login", data={"username": email, "password": "StrongPass123!"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _make_docx() -> bytes:
    import docx

    d = docx.Document()
    d.add_heading("Amit Kumar", level=1)
    d.add_paragraph("SENIOR_POWERBI_LEAD_TOKEN")
    d.add_paragraph("Skills: Power BI, DAX, SQL, Microsoft Fabric")
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def _make_pdf() -> bytes:
    """Minimal but valid single-page PDF with extractable text (no reportlab needed)."""
    text = b"BT /F1 14 Tf 72 720 Td (PDF_RESUME_PARSE_TOKEN) Tj ET"
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(text)).encode() + b" >>\nstream\n" + text + b"\nendstream",
    ]
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = []
    for i, body in enumerate(objs, start=1):
        offsets.append(out.tell())
        out.write(f"{i} 0 obj\n".encode() + body + b"\nendobj\n")
    xref = out.tell()
    out.write(f"xref\n0 {len(objs)+1}\n".encode())
    out.write(b"0000000000 65535 f \n")
    for off in offsets:
        out.write(f"{off:010d} 00000 n \n".encode())
    out.write(
        f"trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    )
    return out.getvalue()


class TestParserUnit:
    def test_txt_parses(self, tmp_path):
        from backend.app.services.resume import parse_resume

        p = tmp_path / "r.txt"
        p.write_text("TXT_TOKEN\nSkills: DAX", encoding="utf-8")
        out = parse_resume(str(p), "txt")
        flat = " ".join(str(v) for v in out.values())
        assert "TXT_TOKEN" in flat

    def test_docx_parses(self, tmp_path):
        from backend.app.services.resume import parse_resume

        p = tmp_path / "r.docx"
        p.write_bytes(_make_docx())
        out = parse_resume(str(p), "docx")
        flat = " ".join(str(v) for v in out.values())
        assert "SENIOR_POWERBI_LEAD_TOKEN" in flat

    def test_pdf_parses(self, tmp_path):
        from backend.app.services.resume import parse_resume

        p = tmp_path / "r.pdf"
        p.write_bytes(_make_pdf())
        out = parse_resume(str(p), "pdf")
        flat = " ".join(str(v) for v in out.values())
        assert "PDF_RESUME_PARSE_TOKEN" in flat


class TestUploadEndpoint:
    def test_docx_upload_creates_resume(self, client):
        headers = _register(client, "upload_docx@example.com")
        r = client.post(
            "/api/v1/resumes/upload",
            files={"file": ("resume.docx", _make_docx(),
                            "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"title": "My DOCX"},
            headers=headers,
        )
        assert r.status_code == 201, r.text
        assert r.json()["file_type"] == "docx"

    def test_pdf_upload_creates_resume(self, client):
        headers = _register(client, "upload_pdf@example.com")
        r = client.post(
            "/api/v1/resumes/upload",
            files={"file": ("resume.pdf", _make_pdf(), "application/pdf")},
            data={"title": "My PDF"},
            headers=headers,
        )
        assert r.status_code == 201, r.text
        assert r.json()["file_type"] == "pdf"

    def test_unsupported_type_rejected(self, client):
        headers = _register(client, "upload_bad@example.com")
        r = client.post(
            "/api/v1/resumes/upload",
            files={"file": ("resume.exe", b"MZ...", "application/octet-stream")},
            headers=headers,
        )
        assert r.status_code == 400

    def test_requires_auth(self, client):
        r = client.post(
            "/api/v1/resumes/upload",
            files={"file": ("resume.txt", b"hello", "text/plain")},
        )
        assert r.status_code in (401, 403)

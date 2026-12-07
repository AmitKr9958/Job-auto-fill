# AI JobPilot Pro — Backend Dockerfile

# Stage 1: builder (deps + native wheels)
FROM python:3.12-slim AS builder
WORKDIR /builder
COPY backend/requirements.txt /builder/requirements.txt
RUN pip install --no-cache-dir --prefix=/install -r /builder/requirements.txt

# Stage 2: runtime (slim, small)
FROM python:3.12-slim AS runtime
ENV PYTHONUNBUFFERED=1
ENV PYTHONIOENCODING=utf-8
# Fail closed on the development JWT default in any image-based deployment.
ENV ENVIRONMENT=production
WORKDIR /app
COPY --from=builder /install /usr/local
# Unified app.* import root inside /app.
COPY backend/app /app/app
COPY backend/alembic.ini /app/alembic.ini
COPY backend/requirements.txt /app/requirements.txt
RUN ln -sf /usr/local/bin/uvicorn /usr/local/bin/uvicorn-entrypoint \
 && cat /app/requirements.txt >/dev/null

# Non-root user
RUN useradd --create-home --shell /bin/bash appuser \
 && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000
# Production entrypoint: uvicorn serves the FastAPI app directly.
# Use 1 worker — Render Free has 512 MB RAM; multiple workers cause OOM.
CMD ["sh", "-c", "alembic -c /app/alembic.ini upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --timeout-keep-alive 30"]

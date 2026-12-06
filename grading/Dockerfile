# Production image of the grading service (deployed to Fly.io, see docs/deploy.md).
# Build from the repo root: `docker build -t zuihitsu-grading grading`
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependencies first (sudachidict-core is a large download), so code changes reuse this layer.
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY zuihitsu_grading ./zuihitsu_grading

RUN useradd --create-home --uid 10001 app
USER app

EXPOSE 8080
# Secrets (GRADING_SHARED_SECRET, ANTHROPIC_API_KEY) come from the environment only.
CMD ["uvicorn", "--factory", "zuihitsu_grading.app:app_from_env", "--host", "0.0.0.0", "--port", "8080"]

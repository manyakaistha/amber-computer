# syntax=docker/dockerfile:1.7
FROM python:3.13.11-slim-bookworm AS python-base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/opt/amber/.venv
WORKDIR /opt/amber

FROM ghcr.io/astral-sh/uv:0.13.7 AS uv-bin

FROM python-base AS build
COPY --from=uv-bin /uv /uvx /usr/local/bin/
RUN apt-get update && apt-get install -y --no-install-recommends build-essential pkg-config libxml2-dev libxslt1-dev libjpeg62-turbo-dev zlib1g-dev && rm -rf /var/lib/apt/lists/*
COPY . .
RUN uv sync --locked --all-packages --no-dev --compile-bytecode

FROM node:26.12.0-bookworm-slim AS ui-build
WORKDIR /ui
COPY apps/mission_control/ ./
RUN npm ci && npm run build

FROM python-base AS runtime
ENV PATH="/opt/amber/.venv/bin:/usr/local/bin:${PATH}" \
    AMBER_STATE_DIR=/data/amber \
    AMBER_DEPLOY_SERVERS_FILE=/run/amber/servers.yaml \
    AMBER_DEPLOY_BIND_HOST=127.0.0.1 \
    AMBER_DEPLOY_HTTP_PORT=8700 \
    AMBER_DEPLOY_EDGE_PORT=8080
RUN apt-get update && apt-get install -y --no-install-recommends \
      nginx tini curl ca-certificates tesseract-ocr ocrmypdf ghostscript qpdf pngquant unpaper jbig2dec \
      libxml2 libxslt1.1 libjpeg62-turbo zlib1g \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 amber \
    && useradd --system --uid 10001 --gid amber --home-dir /nonexistent --shell /usr/sbin/nologin amber \
    && mkdir -p /data/amber /run/amber /run/secrets /run/nginx /var/cache/nginx /var/lib/nginx /var/log/nginx \
    && chown -R amber:amber /data/amber /run/amber /run/nginx /var/cache/nginx /var/lib/nginx /var/log/nginx
COPY --from=build --chown=amber:amber /opt/amber /opt/amber
COPY --from=ui-build --chown=amber:amber /ui/dist /opt/amber/apps/mission_control/dist
COPY --from=build /usr/local/bin/uv /usr/local/bin/uv
COPY --from=build /usr/local/bin/uvx /usr/local/bin/uvx
COPY --chown=amber:amber deploy/nginx.conf /etc/nginx/nginx.conf
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=10s --start-period=60s --retries=3 CMD ["python", "deploy/runtime.py", "health"]
ENTRYPOINT ["/usr/bin/tini", "--", "python", "deploy/runtime.py", "serve"]

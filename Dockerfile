# Stage 1: Build Vite React PWA (contains zero personal or financial data)
FROM node:22-alpine AS web-builder
WORKDIR /app/hud/web
COPY hud/web/package.json hud/web/package-lock.json ./
RUN npm ci
COPY hud/web/ ./
RUN npm run build

# Stage 2: Pure Python stdlib cloud runtime (zero pip installs, zero personal files baked in)
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HUD_CLOUD_MODE=1 \
    PORT=8080
WORKDIR /app
COPY hud/server/ ./hud/server/
COPY hud/cloud_server.py ./hud/cloud_server.py
COPY --from=web-builder /app/hud/web/dist ./hud/web/dist
EXPOSE 8080
CMD ["python3", "hud/cloud_server.py"]

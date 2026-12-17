FROM node:20-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg clamav ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY worker.cjs /app/worker.cjs

CMD ["node", "worker.cjs"]

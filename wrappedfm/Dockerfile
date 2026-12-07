# WrappedFM web: one process, no database. Needs outbound internet
# (Last.fm, Apple Music) and env (LASTFM_API_KEY). No GPU required.
FROM node:22-bookworm-slim

# ffmpeg decodes cover art for the film palette; ca-certificates for TLS.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Bundle the Remotion player for the story page.
RUN npm run web:build

ENV NODE_ENV=production \
  PORT=3300
EXPOSE 3300
CMD ["node", "web/server.mjs"]

#!/usr/bin/env bash
# Vercel-only build. Figma Make builds with .figma/make/deploy instead.
#
# `payload build` would load buildFigmaConfig(), which needs the Figma
# environment, so build the Next.js app directly. On Vercel, payload.config.ts
# switches to src/payload.standalone.ts (Neon Postgres + Vercel Blob). If its
# env vars are missing, the public pages still build and /admin and /api
# return 500.
set -euo pipefail

export NODE_OPTIONS="${NODE_OPTIONS:-} --no-deprecation"

# Figma Make generates this Payload admin stylesheet but does not commit it.
touch 'src/app/(payload)/custom.css'

# Bring the database schema up to date before pages read from it.
if [[ -n "${DATABASE_URL:-}${POSTGRES_URL:-}" && -n "${PAYLOAD_SECRET:-}" ]]; then
  NODE_ENV=production PAYLOAD_STANDALONE=true pnpm exec payload migrate
else
  echo "vercel/build.sh: DATABASE_URL or PAYLOAD_SECRET missing, skipping migrations."
fi

# The OCR model for the upload check (also copied by postinstall).
node scripts/copy-ocr-model.mjs

pnpm exec next build

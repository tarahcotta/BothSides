#!/usr/bin/env bash
# Vercel-only build. Figma Make builds with .figma/make/deploy instead.
#
# `payload build` stops at once outside Figma Make because buildFigmaConfig()
# needs the Figma environment (FIGMA_EID and friends). The app's pages do not
# use Payload yet, so build the Next.js app directly. /admin and /api will not
# work on Vercel; the public pages will.
set -euo pipefail

# Figma Make generates this Payload admin stylesheet but does not commit it.
touch 'src/app/(payload)/custom.css'

NODE_OPTIONS="${NODE_OPTIONS:-} --no-deprecation" pnpm exec next build

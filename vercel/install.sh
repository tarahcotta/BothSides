#!/usr/bin/env bash
# Vercel-only install. Figma Make never runs this file.
#
# @make-kits/tailwind-ui-components comes from Figma's private registry, so a
# plain `pnpm install` on Vercel 404s. Point pnpm at the vendored CSS-only copy
# in vercel/tailwind-ui-components, for this build only. The edits to
# pnpm-workspace.yaml and pnpm-lock.yaml happen in Vercel's checkout and are
# never committed, so Figma Make keeps using the real kit.
set -euo pipefail

cat >> pnpm-workspace.yaml <<'YAML'
  '@make-kits/tailwind-ui-components': file:./vercel/tailwind-ui-components
YAML

pnpm install --no-frozen-lockfile

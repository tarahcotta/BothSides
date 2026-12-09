#!/usr/bin/env bash
# Create a Postgres migration for the Vercel database after changing a
# collection or global. Figma Make never uses these; its database follows the
# config by itself.
#
#   bash vercel/new-migration.sh describe_the_change
#
# Needs dependencies installed (bash vercel/install.sh). It compares the
# config with the last snapshot in vercel/migrations and does not touch any
# real database, but Payload still needs a reachable Postgres to start; point
# DATABASE_URL at a throwaway one (e.g. `docker run -e POSTGRES_PASSWORD=pw
# -p 5432:5432 postgres:17`). Commit the new files in vercel/migrations.
set -euo pipefail

: "${DATABASE_URL:=postgres://postgres:pw@localhost:5432/postgres}"
: "${PAYLOAD_SECRET:=migration-only-secret}"
export DATABASE_URL PAYLOAD_SECRET PAYLOAD_STANDALONE=true
export NODE_OPTIONS="${NODE_OPTIONS:-} --no-deprecation"

pnpm exec payload migrate:create "${1:?name the migration, e.g. add_evidence_files}"

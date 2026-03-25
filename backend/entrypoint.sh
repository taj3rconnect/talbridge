#!/bin/sh
set -e

echo "Pushing database schema..."
npx drizzle-kit push --force 2>&1 || echo "Schema push warning (may already exist)"

echo "Running seed..."
npx tsx src/db/seed.ts 2>&1 || echo "Seed warning (may already exist)"

echo "Starting TalBridge API..."
exec npx tsx src/server.ts

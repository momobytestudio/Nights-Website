# Nights CreMbed API

This API is deployed as a Neon Function against the dedicated `nights` database. It must never use Kona's production database.

## Current deployment

The initial deployment exposes `GET /health`, which verifies database connectivity. Discord OAuth and template routes are not enabled yet.

## Required configuration for the next phase

- `APP_ORIGIN=https://nights.run.place`
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET` (Neon Function secret; never put this in frontend code)
- `DISCORD_REDIRECT_URI`

OAuth must request only the `identify` scope. The API must enforce server-side Discord embed validation, block mentions at the bot send boundary, use random share codes of at least eight characters, and preserve remix attribution separately from embed content.

Arbitrary image URLs remain disabled until a safe image proxy or explicit host allowlist is implemented.

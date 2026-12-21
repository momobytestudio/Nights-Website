# Nights CreMbed API

This API is intended to run as a Neon Function against the dedicated `nights` database. It must never use Kona's production database.

## Current state

The source currently contains a minimal health endpoint and a deliberate OAuth-not-configured response. The Neon Function deployment is **not active yet**: the first build did not include the Node PostgreSQL driver (`pg`), so the runtime could not load the bundle. Do not point the production website at it.

The database schema exists on the isolated `schema-dev` branch. OAuth, sessions, template CRUD, publishing, imports, reporting, and account deletion still need implementation and verification before launch.

## Required configuration for the next phase

- `APP_ORIGIN=https://nights.run.place`
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET` (Neon Function secret; never put this in frontend code)
- `DISCORD_REDIRECT_URI`

OAuth must request only the `identify` scope. The API must enforce server-side Discord embed validation, block mentions at the bot send boundary, use random share codes of at least eight characters, and preserve remix attribution separately from embed content.

Arbitrary image URLs remain disabled until a safe image proxy or explicit host allowlist is implemented.

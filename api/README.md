# Nights CreMbed API

The API runs as the Neon Function `crembedapi` against the dedicated `nights` database on the isolated `schema-dev` branch. It must never use Kona's production database.

## Implemented API

- `GET /health` — database connectivity check.
- `GET /auth/status` — reports whether Discord OAuth secrets are configured.
- `GET /auth/discord` and `GET /auth/discord/callback` — Discord OAuth authorization-code flow, requesting only `identify`.
- `GET /api/me` and `POST /auth/logout` — current session and logout.
- `GET /api/templates` — public gallery with category and text filters.
- `GET /api/templates/mine` — authenticated user's library.
- `GET /api/templates/code?code=NIGHT-...` — public/unlisted share-code lookup.
- `POST /api/templates`, `PATCH /api/templates/:id`, `DELETE /api/templates/:id` — owner-scoped template CRUD.
- `POST /api/templates/:id/import` and `POST /api/templates/code/:code/import` — independent editable copies with source attribution.
- `POST /api/templates/:id/like` and `POST /api/templates/:id/report` — community reactions and reports.
- `DELETE /api/account` — account deletion, including removal of original templates and neutralization of creator attribution on imported copies.

## Required Neon Function environment

Already configured:
- `DATABASE_URL` — secret connection string for the dedicated Nights database.

Still required to enable Discord login:
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET` (secret)
- `DISCORD_REDIRECT_URI=https://br-aged-snow-bictwk13-crembedapi.compute.c-5.ap-southeast-1.aws.neon.tech/auth/discord/callback`

The website origin defaults to `https://nights.run.place`. Set `APP_ORIGIN` only if the website's canonical origin changes.

Add the OAuth values as Neon Function environment secrets/config; never commit them to GitHub or place them in frontend code. Register the exact redirect URI in the Discord application's OAuth2 redirect list. The website asks for no Discord guild or message permissions.

## Security and behavior

- Session tokens and OAuth state are random and only SHA-256 hashes are stored in Postgres.
- Session cookies are Secure, HttpOnly, SameSite=Lax, and host-only.
- OAuth state is one-use and expires after ten minutes.
- API requests are restricted to the configured website origin; JSON bodies are size-limited.
- Server-side validation supports title, description, author, HTTPS embed links, footer, color, up to 25 fields, and up to five HTTPS link buttons; Discord's text-length limits are enforced.
- Public and unlisted templates receive random share codes; private templates do not.
- Importing creates a separate editable copy. Deleting an original does not delete imported copies.
- Account deletion removes original content and anonymizes source attribution on independent copies.
- Rate limits are stored in the Nights database.
- The editor can export a Discord API JSON payload with link-button components. Arbitrary image URLs, raw Discord message sends, and bot-token access are not part of this website API.

## Deployment and verification

The GitHub Actions workflow builds the Node.js 24 function bundle, deploys it to the Nights `schema-dev` branch, and checks `/health` until the database responds. The production website is not deployed by this workflow.

Do not merge the draft pull request or point the production website at this backend until OAuth is configured and end-to-end sign-in, save, publish, import, delete, and account-deletion tests pass.

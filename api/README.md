# Create Embed API

The API runs as the Neon Function `crembedapi` against the dedicated `nights` database on the isolated `schema-dev` branch. It must never use Kona's production database.

## Implemented API

- `GET /health` — database connectivity check.
- `POST /auth/guest` — creates a guest creator profile from a 2–32 character display name, or renames the current guest profile.
- `GET /api/me` and `POST /auth/logout` — current guest session and logout.
- `GET /api/templates` — public gallery with category and text filters.
- `GET /api/templates/mine` — authenticated user's library.
- `GET /api/templates/code?code=NIGHT-...` — public/unlisted share-code lookup.
- `POST /api/templates`, `PATCH /api/templates/:id`, `DELETE /api/templates/:id` — owner-scoped template CRUD.
- `POST /api/templates/:id/import` and `POST /api/templates/code/:code/import` — independent editable copies with source attribution.
- `POST /api/templates/:id/like` and `POST /api/templates/:id/report` — community reactions and reports.
- `DELETE /api/account` — account deletion, including removal of original templates and neutralization of creator attribution on imported copies.

## Required Neon Function environment

Already configured:
- `DATABASE_URL` — secret connection string for the dedicated Create Embed database.

No Discord OAuth credentials are required. Creators use guest profiles with a chosen display name; the API issues a server-side session cookie. The website origin defaults to `https://nights.run.place`. Set `APP_ORIGIN` only if the website's canonical origin changes.

## Security and behavior

- Guest session tokens are random and only SHA-256 hashes are stored in Postgres. Display names are labels, not authentication secrets.
- Session cookies are Secure, HttpOnly, SameSite=None, and host-only so credentialed requests from the separate website origin can send them.
- API requests are restricted to the configured website origin; JSON bodies are size-limited.
- Server-side validation supports title, description, author, HTTPS embed links, footer, color, up to 25 fields, and up to five HTTPS link buttons; Discord's text-length limits are enforced.
- Public and unlisted templates receive random share codes; private templates do not.
- Importing creates a separate editable copy. Deleting an original does not delete imported copies.
- Account deletion removes original content and anonymizes source attribution on independent copies.
- Rate limits are stored in the Nights database.
- The editor can export a Discord API JSON payload with link-button components. Arbitrary image URLs, raw Discord message sends, and bot-token access are not part of this website API.

## Deployment and verification

The GitHub Actions workflow builds the Node.js 24 function bundle, deploys it to the Nights `schema-dev` branch, and checks `/health` until the database responds. The production website is not deployed by this workflow.

Do not merge the draft pull request or point the production website at this backend until guest-profile creation/rename and the full save, publish, import, like, report, logout, and account-deletion flows pass.

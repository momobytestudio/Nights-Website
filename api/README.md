# Create Embed API

The API runs as the Neon Function `crembedapi` against the dedicated `nights` database on the isolated `schema-dev` branch. It must never use Kona's production database.

## Discord authentication

- `GET /auth/discord` — starts Discord OAuth2 with the minimum `identify guilds` scopes.
- `GET /auth/discord/callback` — validates one-time state, exchanges the code, links an existing guest session when present, and creates a durable Discord-backed session.
- `POST /auth/discord/disconnect` — disconnects Discord without deleting templates or server configurations.
- `GET /api/me` — returns the current account.
- `GET /api/guilds` — refreshes the Discord user's guild list and returns servers where the user owns the server or has Manage Server/Administrator permission.

New guest account registration is disabled; the legacy `POST /auth/guest` route returns HTTP 410. Existing guest sessions remain valid so their owners can sign in with Discord and link their existing profile. When a guest session signs into Discord, its templates, likes, reports, and attribution are linked to the Discord identity. If that Discord identity already has a Create Embed account, guest-owned content is merged into the existing account without deleting independent imports.

## Per-server Kona messages

- `GET /api/guilds/:guildId/messages/:type` — reads the saved configuration after a fresh Discord permission check.
- `PUT /api/guilds/:guildId/messages/:type` — saves a versioned configuration after a fresh Discord permission check.
- Supported types: `welcome`, `goodbye`, `boost`, `ticket`, and `reaction_roles`.
- `GET /internal/kona/guilds/:guildId/messages/:type` — bot-only read endpoint authenticated with `x-kona-integration-key`.

Create Embed only stores the visual message configuration. Kona remains responsible for event handling, sending messages, buttons, ticket creation, and reaction-role assignment. The website must never execute arbitrary code or accept a user-supplied bot token.

## Existing template API

- `GET /api/templates` — public gallery with category and text filters.
- `GET /api/templates/mine` — authenticated user's library.
- `GET /api/templates/code?code=NIGHT-...` — public/unlisted share-code lookup.
- `POST /api/templates`, `PATCH /api/templates/:id`, `DELETE /api/templates/:id` — owner-scoped template CRUD.
- `POST /api/templates/:id/import` and `POST /api/templates/code/:code/import` — independent editable copies with source attribution.
- `POST /api/templates/:id/like` and `POST /api/templates/:id/report` — community reactions and reports.
- `DELETE /api/account` — account deletion.

## Required Neon Function environment

- `DATABASE_URL` — connection string for the dedicated Create Embed database.
- `APP_ORIGIN` — canonical website origin; defaults to `https://nights.run.place`.
- `DISCORD_CLIENT_ID` — Discord application client ID.
- `DISCORD_CLIENT_SECRET` — Discord OAuth client secret.
- `DISCORD_REDIRECT_URI` — exact callback URL: `https://br-aged-snow-bictwk13-crembedapi.compute.c-5.ap-southeast-1.aws.neon.tech/auth/discord/callback`.
- `DISCORD_TOKEN_ENCRYPTION_KEY` — base64-encoded 32-byte random key used for AES-256-GCM encryption of OAuth access/refresh tokens. Generate a new secret; never commit it.
- `KONA_INTEGRATION_KEY` — long random shared secret used only by Kona's backend when fetching saved message configurations.

OAuth tokens are encrypted at rest and refreshed server-side. The API does not store Discord bot tokens.

## Database migration and deployment

Apply `api/migrations/002_discord_oauth_server_messages.sql` to the Create Embed `nights` database on the `schema-dev` branch before deploying this API version. This migration is additive and preserves guest profiles and templates. Do not apply it to Kona's database.

Deploy the Neon Function only after the migration and required environment variables are configured. Run the API and OAuth smoke tests before production release. The production website is not deployed by the Neon function workflow.

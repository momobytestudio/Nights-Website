# Create Embed Privacy Policy

**Effective date:** December 21, 2026  
**Last updated:** December 21, 2026

This policy explains how MomoByte Studio ("we", "us", or "our") handles information when you use Create Embed, the website and template-sharing service for creating Discord embeds.

## 1. Information we collect

Depending on the features you use, Create Embed may process:

- **Discord account information:** your Discord user ID, username, display name, and avatar hash, received through Discord OAuth2 `identify`.
- **Server access information:** server IDs, names, icon hashes, ownership status, and permission bitfields received through the Discord OAuth2 `guilds` scope so we can show servers you manage and verify permissions.
- **Authentication data:** hashed session tokens, session expiry and last-use timestamps. The raw session token is held in a Secure, HttpOnly browser cookie and is not stored in the database. The cookie is used for requests between the website and its separately hosted API.
- **Template data:** titles, categories, embed content, visibility settings, share codes, creator preferences, creation/update/publication timestamps, and remix/source attribution references.
- **Community activity and safety data:** likes, reports, moderation actions, and rate-limit counters.
- **Server message configurations:** the server ID, selected Kona message type, channel ID if supplied, message text, embed content, enabled state, version, and the account that last updated it.
- **OAuth security data:** hashed website session tokens, one-time OAuth state hashes, and encrypted Discord access/refresh tokens with expiry timestamps. OAuth tokens are encrypted at rest using AES-256-GCM and are used only to refresh Discord identity and server-permission information.
- **Technical data:** request and error information needed to secure, troubleshoot, and operate the service. Hosting and database providers may process connection and infrastructure metadata.

Do not put passwords, payment details, private messages, or other sensitive personal information into template fields.

## 2. How we use information

We use this information to authenticate your account, list servers you can manage, verify server permissions, save per-server Kona message designs, provide those designs to Kona, save templates, publish and discover community templates, create independent imported copies, display creator attribution, prevent abuse, investigate reports, enforce our Terms, and maintain the service.

We do not sell personal information.

## 3. Authentication and providers

Create Embed uses Discord OAuth2 with only the `identify` and `guilds` scopes. We do not request access to your messages, friends, or Discord connections. We use the server list only to display servers you own or can manage and to recheck permissions when you view or save a server configuration. We encrypt OAuth access and refresh tokens at rest and do not store Discord bot tokens. You can disconnect Discord from your account; doing so removes the stored OAuth credentials and cached server list but does not delete your templates or saved server configurations. Existing guest profiles can be linked when their current browser session signs in with Discord. Website session tokens are random and only their hashes are stored.

Discord provides identity and server-permission data under its own privacy terms. Neon provides database and backend infrastructure. These providers process information to operate the service and may store or process it in regions outside your country. Their own privacy terms also apply.

## 4. Templates, visibility, and attribution

- **Private** templates are available only to their owner through the authenticated service.
- **Unlisted** templates can be accessed by people who have the share code or link.
- **Public** templates can appear in the community gallery.
- Importing a template creates a separate editable copy. Editing or deleting the original does not overwrite or delete that copy.
- A remix may retain a source-template and source-creator reference for attribution. If the original creator deletes their account, that reference is cleared and the copy may show neutral wording such as "a community creator." The copied embed content remains independent.
- When an account is deleted, that creator's original templates are removed from the gallery and deleted from the service. Existing imported copies remain, with the creator reference removed.

## 5. Retention and deletion

You may delete individual templates or request deletion of your Create Embed account. Account deletion removes your account profile, active sessions, private drafts, and original templates. Existing copies held by other users remain because they are independent designs; attribution identifying the deleted creator is removed. Reports or security records may be retained only where reasonably necessary to address abuse, comply with law, or protect the service, and are not retained to preserve public creator attribution.

Operational backups and provider logs may persist for a limited period under provider retention systems before being overwritten. We will not use those backups to restore deleted content to normal service.

To request help with a privacy matter, contact us through the [Kona Support Server](https://discord.gg/G3FEzu7ae2). Account deletion is available inside the website while you are signed in. Discord OAuth provides a verified account identity for ownership checks. If you had an older, unlinked guest profile and lost its browser session before connecting Discord, we may be unable to restore access to that legacy profile. Do not send passwords, session cookies, or other authentication secrets.

## 6. Security

We use reasonable safeguards such as hashed session tokens, Secure and HttpOnly cookies, access controls, rate limits, and server-side template validation. No online service can guarantee absolute security. Never share your private template codes or session access.

## 7. Changes and contact

We may update this policy as the service changes. We will revise the effective or last-updated date when material changes are made. For questions or privacy requests, contact MomoByte Studio through the support server linked above.

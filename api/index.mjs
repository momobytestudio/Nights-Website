import pg from "pg";
import { createHash, randomBytes, randomUUID, timingSafeEqual, createCipheriv, createDecipheriv } from "node:crypto";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: { rejectUnauthorized: true }
});

const APP_ORIGIN = process.env.APP_ORIGIN || "https://nights.run.place";
const COOKIE_NAME = "__Host-nights_session";
const SESSION_DAYS = 30;
const CATEGORIES = new Set(["welcome", "announcement", "support", "utility", "other"]);
const VISIBILITIES = new Set(["private", "unlisted", "public"]);
const REPORT_REASONS = new Set(["phishing", "harassment", "malware", "copyright", "spam", "other"]);
const SHARE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
const cookieValue = (request, name) => {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
};
const cookie = (name, value, maxAge, httpOnly = true) =>
  name + "=" + encodeURIComponent(value) + "; Path=/; Max-Age=" + maxAge +
  "; Secure; SameSite=None" + (httpOnly ? "; HttpOnly" : "");

function headers(request) {
  const origin = request.headers.get("origin");
  const result = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "same-origin",
    "vary": "Origin"
  });
  if (origin === APP_ORIGIN) {
    result.set("access-control-allow-origin", APP_ORIGIN);
    result.set("access-control-allow-credentials", "true");
  }
  return result;
}
function json(request, data, status = 200, extraHeaders = {}) {
  const h = headers(request);
  for (const [key, value] of Object.entries(extraHeaders)) h.append(key, value);
  return new Response(JSON.stringify(data), { status, headers: h });
}
function fail(request, status, code, message) {
  return json(request, { error: { code, message } }, status);
}
async function readBody(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 32768) throw Object.assign(new Error("Request body is too large."), { status: 413 });
  const raw = await request.text();
  if (raw.length > 32768) throw Object.assign(new Error("Request body is too large."), { status: 413 });
  try { return raw ? JSON.parse(raw) : {}; }
  catch { throw Object.assign(new Error("Request body must be valid JSON."), { status: 400 }); }
}
function validEmbed(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const allowed = new Set(["title", "description", "footer", "color", "author", "url", "image", "thumbnail", "timestamp", "fields", "buttons"]);
  if (Object.keys(value).some((key) => !allowed.has(key))) return null;
  if (["title", "description", "footer", "color", "author", "url", "image", "thumbnail"].some((key) => value[key] !== undefined && typeof value[key] !== "string")) return null;
  if (value.fields !== undefined && !Array.isArray(value.fields)) return null;
  if (value.buttons !== undefined && !Array.isArray(value.buttons)) return null;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const description = typeof value.description === "string" ? value.description : "";
  const footer = typeof value.footer === "string" ? value.footer : "";
  const author = typeof value.author === "string" ? value.author.trim() : "";
  const url = typeof value.url === "string" ? value.url.trim() : "";
  const image = typeof value.image === "string" ? value.image.trim() : "";
  const thumbnail = typeof value.thumbnail === "string" ? value.thumbnail.trim() : "";
  const timestamp = value.timestamp === true;
  const color = typeof value.color === "string" ? value.color : "#9B83FF";
  const fields = Array.isArray(value.fields) ? value.fields : [];
  const buttons = Array.isArray(value.buttons) ? value.buttons : [];
  if (title.length > 256 || description.length > 4000 || footer.length > 2048 || author.length > 256 || url.length > 2048 || image.length > 2048 || thumbnail.length > 2048) return null;
  if (!/^#[0-9a-fA-F]{6}$/.test(color) || fields.length > 25 || buttons.length > 5) return null;
  for (const target of [url, image, thumbnail].filter(Boolean)) {
    try { const parsed = new URL(target); if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null; }
    catch { return null; }
  }
  if (value.timestamp !== undefined && typeof value.timestamp !== "boolean") return null;
  const cleanFields = [];
  for (const field of fields) {
    if (!field || typeof field !== "object" || Array.isArray(field)) return null;
    if (Object.keys(field).some((key) => !["name", "value", "inline"].includes(key))) return null;
    if (typeof field.name !== "string" || typeof field.value !== "string") return null;
    const name = field.name.trim(), text = field.value;
    if (!name || !text.trim() || name.length > 256 || text.length > 1024) return null;
    if (field.inline !== undefined && typeof field.inline !== "boolean") return null;
    cleanFields.push({ name, value: text, inline: field.inline === true });
  }
  const cleanButtons = [];
  for (const button of buttons) {
    if (!button || typeof button !== "object" || Array.isArray(button)) return null;
    if (Object.keys(button).some((key) => !["label", "url"].includes(key))) return null;
    if (typeof button.label !== "string" || typeof button.url !== "string") return null;
    const label = button.label.trim(), target = button.url.trim();
    if (!label || label.length > 80 || target.length > 2048) return null;
    try { const parsed = new URL(target); if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null; }
    catch { return null; }
    cleanButtons.push({ label, url: target });
  }
  const totalText = title.length + description.length + footer.length + author.length +
    cleanFields.reduce((sum, field) => sum + field.name.length + field.value.length, 0);
  if (totalText > 6000) return null;
  if (!title && !description && !author && cleanFields.length === 0) return null;
  return {
    version: 1,
    title,
    description,
    footer,
    color: color.toUpperCase(),
    author,
    url,
    image,
    thumbnail,
    timestamp,
    fields: cleanFields,
    buttons: cleanButtons
  };
}
function validTemplateTitle(value) {
  if (typeof value !== "string") return null;
  const title = value.trim();
  return title.length > 0 && title.length <= 80 ? title : null;
}
function makeShareCode() {
  let code = "";
  for (let i = 0; i < 8; i++) code += SHARE_ALPHABET[randomBytes(1)[0] % SHARE_ALPHABET.length];
  return "NIGHT-" + code;
}
async function createShareCode(client) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = makeShareCode();
    const found = await client.query("SELECT 1 FROM templates WHERE share_code = $1", [code]);
    if (!found.rowCount) return code;
  }
  throw new Error("Unable to allocate a share code.");
}
async function rateLimit(request, action, identity, limit, windowSeconds) {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  const ip = forwarded.split(",")[0].trim().slice(0, 80) || "unknown";
  const key = sha256(String(identity || ip));
  const seconds = Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds;
  const start = new Date(seconds * 1000);
  const result = await pool.query(
    "INSERT INTO rate_limit_counters (bucket_key, action, window_start, hits, updated_at) VALUES ($1,$2,$3,1,now()) " +
    "ON CONFLICT (bucket_key, action, window_start) DO UPDATE SET hits = rate_limit_counters.hits + 1, updated_at = now() RETURNING hits",
    [key, action, start]
  );
  if (Math.random() < 0.01) {
    await pool.query("DELETE FROM rate_limit_counters WHERE updated_at < now() - interval '2 days'").catch(() => {});
  }
  return result.rows[0].hits <= limit;
}
async function currentUser(request) {
  const token = cookieValue(request, COOKIE_NAME);
  if (!token || token.length < 32) return null;
  const result = await pool.query(
    "SELECT u.discord_user_id, u.discord_account_id, u.username, u.global_name, u.avatar_hash, u.managed_guilds FROM sessions s JOIN users u ON u.discord_user_id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()",
    [sha256(token)]
  );
  if (!result.rowCount) return null;
  await pool.query("UPDATE sessions SET last_seen_at = now() WHERE token_hash = $1", [sha256(token)]).catch(() => {});
  return result.rows[0];
}
function publicUser(row) {
  return {
    id: row.discord_user_id,
    username: row.username,
    global_name: row.global_name,
    avatar: row.avatar_hash,
    discord_connected: Boolean(row.discord_account_id),
    guilds: Array.isArray(row.managed_guilds) ? row.managed_guilds : []
  };
}
function templateDto(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    visibility: row.visibility,
    share_code: row.share_code,
    content: row.content,
    creator: row.show_creator ? (row.creator_username || null) : null,
    creator_id: row.show_creator ? (row.creator_id || null) : null,
    source_template_id: row.source_template_id,
    source_credit_state: row.source_credit_state,
    show_creator: row.show_creator !== false,
    likes: Number(row.like_count || 0),
    liked: Boolean(row.liked),
    created_at: row.created_at,
    updated_at: row.updated_at,
    published_at: row.published_at
  };
}
const TEMPLATE_SELECT =
  "SELECT t.*, u.username AS creator_username, u.discord_user_id AS creator_id, " +
  "(SELECT count(*)::int FROM template_likes l WHERE l.template_id = t.id) AS like_count " +
  "FROM templates t LEFT JOIN users u ON u.discord_user_id = t.owner_id ";
async function requireUser(request) {
  const user = await currentUser(request);
  if (!user) return { error: fail(request, 401, "authentication_required", "Sign in with Discord to continue.") };
  return { user };
}

function randomInternalUserId() {
  return String((randomBytes(9).readBigUInt64BE(0) % 900000000000000000n) + 100000000000000000n);
}
function validMessageConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const allowedTypes = new Set(["welcome", "goodbye", "boost", "ticket", "reaction_roles"]);
  if (!allowedTypes.has(value.type)) return null;
  const payload = validEmbed(value.embed);
  if (!payload) return null;
  const content = typeof value.content === "string" ? value.content : "";
  if (content.length > 2000) return null;
  const allowedVariables = new Set(["{user}", "{mention}", "{server}", "{membercount}", "{username}", "{ticket_channel}"]);
  const text = content + JSON.stringify(payload);
  const variables = [...text.matchAll(/\{[a-z_]+\}/g)].map((match) => match[0]);
  if (variables.some((token) => !allowedVariables.has(token))) return null;
  const channelId = value.channel_id == null ? null : String(value.channel_id);
  if (channelId && !/^\d{17,20}$/.test(channelId)) return null;
  return { version: 1, type: value.type, enabled: value.enabled !== false, channel_id: channelId, content, embed: payload };
}
function oauthEncryptionKey() {
  const key = Buffer.from(process.env.DISCORD_TOKEN_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32) throw new Error("Discord token encryption is not configured.");
  return key;
}
function encryptOAuthToken(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", oauthEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}
function decryptOAuthToken(value) {
  const [iv, tag, encrypted] = String(value || "").split(".");
  if (!iv || !tag || !encrypted) throw new Error("Stored Discord authorization is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", oauthEncryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]).toString("utf8"));
}
async function refreshManagedGuilds(userId) {
  const stored = await pool.query("SELECT discord_oauth_token,discord_token_expires_at FROM users WHERE discord_user_id=$1", [userId]);
  if (!stored.rowCount || !stored.rows[0].discord_oauth_token) throw Object.assign(new Error("Reconnect Discord to refresh your server permissions."), { status: 401 });
  let token = decryptOAuthToken(stored.rows[0].discord_oauth_token);
  let expiresAt = new Date(stored.rows[0].discord_token_expires_at || 0);
  if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() < Date.now() + 60000) {
    const refreshed = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID || "",
        client_secret: process.env.DISCORD_CLIENT_SECRET || "",
        grant_type: "refresh_token",
        refresh_token: token.refresh_token || ""
      })
    });
    if (!refreshed.ok) throw Object.assign(new Error("Reconnect Discord to refresh your server permissions."), { status: 401 });
    const next = await refreshed.json();
    token = { access_token: next.access_token, refresh_token: next.refresh_token || token.refresh_token };
    expiresAt = new Date(Date.now() + Number(next.expires_in || 0) * 1000);
    await pool.query("UPDATE users SET discord_oauth_token=$1,discord_token_expires_at=$2,updated_at=now() WHERE discord_user_id=$3",
      [encryptOAuthToken(token), expiresAt, userId]);
  }
  const response = await fetch("https://discord.com/api/users/@me/guilds", { headers: { authorization: "Bearer " + token.access_token } });
  if (!response.ok) throw Object.assign(new Error("Reconnect Discord to refresh your server permissions."), { status: 401 });
  const rows = await response.json();
  const guilds = rows.filter((guild) => {
    try {
      const permissions = BigInt(guild.permissions || "0");
      return guild.owner === true || (permissions & 0x8n) !== 0n || (permissions & 0x20n) !== 0n;
    } catch { return false; }
  }).slice(0, 250).map((guild) => ({
    id: String(guild.id), name: String(guild.name || "Unknown server").slice(0, 100),
    icon: guild.icon || null, owner: guild.owner === true, permissions: String(guild.permissions || "0")
  }));
  await pool.query("UPDATE users SET managed_guilds=$1::jsonb,updated_at=now() WHERE discord_user_id=$2", [JSON.stringify(guilds), userId]);
  return guilds;
}
async function hasGuildManagePermission(user, guildId) {
  if (!user?.discord_account_id || !Array.isArray(user.managed_guilds)) return false;
  const guild = user.managed_guilds.find((item) => item.id === guildId);
  if (!guild) return false;
  try {
    const permissions = BigInt(guild.permissions || "0");
    return guild.owner === true || (permissions & 0x8n) !== 0n || (permissions & 0x20n) !== 0n;
  } catch { return false; }
}
\nfunction normalizeCode(code) {
  return String(code || "").trim().toUpperCase();
}
function safeTemplate(row, liked = false) {
  const dto = templateDto(row);
  dto.liked = liked;
  return dto;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();

    if (method === "OPTIONS") {
      const origin = request.headers.get("origin");
      if (origin && origin !== APP_ORIGIN) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": APP_ORIGIN,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "600",
          "vary": "Origin"
        }
      });
    }
    const origin = request.headers.get("origin");
    if (origin && origin !== APP_ORIGIN) return fail(request, 403, "origin_not_allowed", "This origin is not allowed.");
    if (method !== "GET" && method !== "HEAD" && !request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      return fail(request, 415, "json_required", "Send this request as application/json.");
    }

    try {

      if (method === "GET" && path === "/auth/discord") {
        const clientId = process.env.DISCORD_CLIENT_ID;
        const redirectUri = process.env.DISCORD_REDIRECT_URI;
        if (!clientId || !process.env.DISCORD_CLIENT_SECRET || !redirectUri) {
          return fail(request, 503, "oauth_not_configured", "Discord sign-in is not configured yet.");
        }
        const state = randomToken(32);
        const guestToken = cookieValue(request, COOKIE_NAME);
        let guestUserId = null;
        if (guestToken && guestToken.length >= 32) {
          const existing = await pool.query("SELECT user_id FROM sessions WHERE token_hash=$1 AND expires_at>now()", [sha256(guestToken)]);
          if (existing.rowCount) guestUserId = existing.rows[0].user_id;
        }
        await pool.query("INSERT INTO create_embed_oauth_states (state_hash, guest_user_id, expires_at) VALUES ($1,$2,now()+interval '10 minutes')", [sha256(state), guestUserId]);
        const authorize = new URL("https://discord.com/oauth2/authorize");
        authorize.searchParams.set("client_id", clientId);
        authorize.searchParams.set("redirect_uri", redirectUri);
        authorize.searchParams.set("response_type", "code");
        authorize.searchParams.set("scope", "identify guilds");
        authorize.searchParams.set("state", state);
        return new Response(null, { status: 302, headers: {
          location: authorize.toString(),
          "set-cookie": cookie("__Host-create_embed_oauth_state", state, 600),
          "cache-control": "no-store"
        } });
      }

      if (method === "GET" && path === "/auth/discord/callback") {
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state || state.length > 256) return new Response(null, { status: 302, headers: { location: APP_ORIGIN + "/?oauth=failed" } });
        const stateCookie = cookieValue(request, "__Host-create_embed_oauth_state");
        if (!stateCookie || stateCookie !== state) return new Response(null, { status: 302, headers: { location: APP_ORIGIN + "/?oauth=invalid_state", "set-cookie": cookie("__Host-create_embed_oauth_state", "", 0) } });
        const stateRow = await pool.query("DELETE FROM create_embed_oauth_states WHERE state_hash=$1 AND expires_at>now() RETURNING guest_user_id", [sha256(state)]);
        if (!stateRow.rowCount) return new Response(null, { status: 302, headers: { location: APP_ORIGIN + "/?oauth=invalid_state", "set-cookie": cookie("__Host-create_embed_oauth_state", "", 0) } });
        const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: process.env.DISCORD_CLIENT_ID || "",
            client_secret: process.env.DISCORD_CLIENT_SECRET || "",
            grant_type: "authorization_code",
            code,
            redirect_uri: process.env.DISCORD_REDIRECT_URI || ""
          })
        });
        if (!tokenResponse.ok) throw new Error("Discord OAuth token exchange failed.");
        const tokenData = await tokenResponse.json();
        const discordHeaders = { authorization: "Bearer " + tokenData.access_token };
        const [profileResponse, guildsResponse] = await Promise.all([
          fetch("https://discord.com/api/users/@me", { headers: discordHeaders }),
          fetch("https://discord.com/api/users/@me/guilds", { headers: discordHeaders })
        ]);
        if (!profileResponse.ok || !guildsResponse.ok) throw new Error("Discord account information could not be loaded.");
        const profile = await profileResponse.json();
        const guildRows = await guildsResponse.json();
        if (!/^\d{17,20}$/.test(String(profile.id))) throw new Error("Discord returned an invalid account identifier.");
        const managedGuilds = guildRows.filter((guild) => {
          try {
            const permissions = BigInt(guild.permissions || "0");
            return guild.owner === true || (permissions & 0x8n) !== 0n || (permissions & 0x20n) !== 0n;
          } catch { return false; }
        }).slice(0, 250).map((guild) => ({
          id: String(guild.id), name: String(guild.name || "Unknown server").slice(0, 100),
          icon: guild.icon || null, owner: guild.owner === true, permissions: String(guild.permissions || "0")
        }));
        const avatar = profile.avatar || null;
        const encryptedOAuthToken = encryptOAuthToken({ access_token: tokenData.access_token, refresh_token: tokenData.refresh_token });
        const oauthExpiresAt = new Date(Date.now() + Number(tokenData.expires_in || 0) * 1000);
        const username = String(profile.username || "Discord user").slice(0, 32);
        const globalName = String(profile.global_name || profile.username || "Discord user").slice(0, 64);
        const client = await pool.connect();
        let userId;
        try {
          await client.query("BEGIN");
          const linked = await client.query("SELECT discord_user_id FROM users WHERE discord_account_id=$1 FOR UPDATE", [String(profile.id)]);
          if (linked.rowCount) {
            userId = linked.rows[0].discord_user_id;
            const guestId = stateRow.rows[0].guest_user_id;
            if (guestId && guestId !== userId) {
              await client.query("UPDATE templates SET owner_id=$1 WHERE owner_id=$2", [userId, guestId]);
              await client.query("UPDATE templates SET source_creator_id=$1 WHERE source_creator_id=$2", [userId, guestId]);
              await client.query("DELETE FROM template_likes old_like USING template_likes keep_like WHERE old_like.user_id=$2 AND keep_like.user_id=$1 AND old_like.template_id=keep_like.template_id", [userId, guestId]);
              await client.query("UPDATE template_likes SET user_id=$1 WHERE user_id=$2", [userId, guestId]);
              await client.query("DELETE FROM template_reports old_report USING template_reports keep_report WHERE old_report.reporter_id=$2 AND keep_report.reporter_id=$1 AND old_report.template_id=keep_report.template_id", [userId, guestId]);
              await client.query("UPDATE template_reports SET reporter_id=$1 WHERE reporter_id=$2", [userId, guestId]);
              await client.query("DELETE FROM users WHERE discord_user_id=$1", [guestId]);
            }
          } else if (stateRow.rows[0].guest_user_id) {
            userId = stateRow.rows[0].guest_user_id;
            await client.query("UPDATE users SET discord_account_id=$1,username=$2,global_name=$3,avatar_hash=$4,managed_guilds=$5::jsonb,discord_oauth_token=$6,discord_token_expires_at=$7,updated_at=now() WHERE discord_user_id=$8",
              [String(profile.id), username, globalName, avatar, JSON.stringify(managedGuilds), encryptedOAuthToken, oauthExpiresAt, userId]);
          } else {
            userId = randomInternalUserId();
            await client.query("INSERT INTO users (discord_user_id,discord_account_id,username,global_name,avatar_hash,managed_guilds,discord_oauth_token,discord_token_expires_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)",
              [userId, String(profile.id), username, globalName, avatar, JSON.stringify(managedGuilds), encryptedOAuthToken, oauthExpiresAt]);
          }
          await client.query("UPDATE users SET discord_account_id=$1,username=$2,global_name=$3,avatar_hash=$4,managed_guilds=$5::jsonb,discord_oauth_token=$6,discord_token_expires_at=$7,updated_at=now() WHERE discord_user_id=$8",
            [String(profile.id), username, globalName, avatar, JSON.stringify(managedGuilds), encryptedOAuthToken, oauthExpiresAt, userId]);
          await client.query("COMMIT");
        } catch (error) { await client.query("ROLLBACK").catch(() => {}); throw error; }
        finally { client.release(); }
        const sessionToken = randomToken(48);
        await pool.query("INSERT INTO sessions (user_id,token_hash,expires_at) VALUES ($1,$2,now()+interval '30 days')", [userId, sha256(sessionToken)]);
        return new Response(null, { status: 302, headers: {
          location: APP_ORIGIN + "/?view=servers&oauth=success",
          "set-cookie": cookie(COOKIE_NAME, sessionToken, SESSION_DAYS * 86400),
          "cache-control": "no-store"
        }});
      }


      if (method === "POST" && path === "/internal/kona/presence") {
        const expected = process.env.KONA_INTEGRATION_KEY;
        const supplied = request.headers.get("x-kona-integration-key") || "";
        if (!expected || supplied.length !== expected.length || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
          return fail(request, 401, "integration_unauthorized", "Kona integration authentication failed.");
        }
        const body = await readBody(request);
        if (!Array.isArray(body.guild_ids) || body.guild_ids.length > 5000 ||
            body.guild_ids.some((id) => typeof id !== "string" || !/^\d{17,20}$/.test(id))) {
          return fail(request, 400, "invalid_guild_list", "Provide a valid list of Discord server IDs.");
        }
        if (body.guild_ids.length) {
          await pool.query(
            "INSERT INTO kona_guild_presence (guild_id,last_seen_at,updated_at) SELECT id,now(),now() FROM unnest($1::text[]) AS id ON CONFLICT (guild_id) DO UPDATE SET last_seen_at=now(),updated_at=now()",
            [body.guild_ids]
          );
        }
        return json(request, { ok: true, tracked: body.guild_ids.length });
      }

      if (method === "GET" && path === "/api/guilds") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        if (!auth.user.discord_account_id) return fail(request, 403, "discord_required", "Connect a Discord account to manage servers.");
        const guilds = await refreshManagedGuilds(auth.user.discord_user_id);
        const presence = await pool.query("SELECT guild_id FROM kona_guild_presence WHERE last_seen_at > now() - interval '3 minutes'");
        const onlineGuilds = new Set(presence.rows.map((row) => row.guild_id));
        return json(request, { guilds: guilds.map((guild) => ({ ...guild, kona_installed: onlineGuilds.has(guild.id) })) });
      }

      const guildConfigMatch = path.match(/^\/api\/guilds\/(\d{17,20})\/messages\/([a-z_]+)$/);
      if (guildConfigMatch && (method === "GET" || method === "PUT")) {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        const [, guildId, messageType] = guildConfigMatch;
        auth.user.managed_guilds = await refreshManagedGuilds(auth.user.discord_user_id);
        if (!await hasGuildManagePermission(auth.user, guildId)) return fail(request, 403, "guild_permission_required", "You need Manage Server or Administrator permission for this server.");
        const botPresence = await pool.query("SELECT 1 FROM kona_guild_presence WHERE guild_id=$1 AND last_seen_at > now() - interval '3 minutes'", [guildId]);
        if (!botPresence.rowCount) return fail(request, 409, "kona_not_installed", "Kona is not currently detected in this server. Invite Kona and try again.");
        if (!["welcome", "goodbye", "boost", "ticket", "reaction_roles"].includes(messageType)) return fail(request, 400, "invalid_message_type", "That message type is not supported.");
        if (method === "GET") {
          const result = await pool.query("SELECT config,version,updated_at FROM guild_message_configs WHERE guild_id=$1 AND message_type=$2", [guildId, messageType]);
          return json(request, { config: result.rows[0]?.config || null, version: result.rows[0]?.version || 0, updated_at: result.rows[0]?.updated_at || null });
        }
        if (!(await rateLimit(request, "guild_message_save", auth.user.discord_user_id, 120, 3600))) return fail(request, 429, "rate_limited", "Too many configuration changes. Please try again later.");
        const body = await readBody(request);
        const config = validMessageConfig({ ...body, type: messageType });
        if (!config) return fail(request, 400, "invalid_message_config", "Check the message text, embed fields, links, and supported variables.");
        const saved = await pool.query(
          "INSERT INTO guild_message_configs (guild_id,message_type,config,updated_by) VALUES ($1,$2,$3::jsonb,$4) ON CONFLICT (guild_id,message_type) DO UPDATE SET config=EXCLUDED.config,version=guild_message_configs.version+1,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING config,version,updated_at",
          [guildId, messageType, JSON.stringify(config), auth.user.discord_user_id]
        );
        return json(request, { ...saved.rows[0], ok: true });
      }

      if (method === "GET" && path.startsWith("/internal/kona/guilds/")) {
        const expected = process.env.KONA_INTEGRATION_KEY;
        const supplied = request.headers.get("x-kona-integration-key") || "";
        if (!expected || supplied.length !== expected.length || !expected || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
          return fail(request, 401, "integration_unauthorized", "Kona integration authentication failed.");
        }
        const parts = path.split("/");
        const guildId = parts[4], messageType = parts[6];
        if (!/^\d{17,20}$/.test(guildId || "") || !["welcome", "goodbye", "boost", "ticket", "reaction_roles"].includes(messageType || "")) return fail(request, 400, "invalid_request", "Invalid server or message type.");
        const result = await pool.query("SELECT config,version,updated_at FROM guild_message_configs WHERE guild_id=$1 AND message_type=$2", [guildId, messageType]);
        return json(request, { config: result.rows[0]?.config || null, version: result.rows[0]?.version || 0, updated_at: result.rows[0]?.updated_at || null });
      }

      if (method === "GET" && path === "/health") {
        await pool.query("SELECT 1");
        return json(request, { ok: true, service: "nights-crembed-api", database: "connected", version: 3 });
      }

      if (method === "POST" && path === "/auth/guest") {
        if (!(await rateLimit(request, "guest_start", null, 20, 3600))) return fail(request, 429, "rate_limited", "Please wait before trying again.");
        const body = await readBody(request);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name.length < 2 || name.length > 32 || /[\u0000-\u001f\u007f]/.test(name)) {
          return fail(request, 400, "invalid_display_name", "Display names must be 2–32 characters and cannot contain control characters.");
        }
        const existingToken = cookieValue(request, COOKIE_NAME);
        let userId = null;
        if (existingToken && existingToken.length >= 32) {
          const existing = await pool.query(
            "SELECT u.discord_user_id FROM sessions s JOIN users u ON u.discord_user_id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()",
            [sha256(existingToken)]
          );
          if (existing.rowCount) userId = existing.rows[0].discord_user_id;
        }
        if (userId) {
          await pool.query("UPDATE users SET username=$1, global_name=$1, updated_at=now() WHERE discord_user_id=$2", [name, userId]);
          return json(request, { user: { id: userId, username: name, global_name: name, avatar: null } });
        }
        userId = String((randomBytes(9).readBigUInt64BE(0) % 900000000000000000n) + 100000000000000000n);
        await pool.query(
          "INSERT INTO users (discord_user_id, username, global_name, avatar_hash) VALUES ($1,$2,$2,NULL)",
          [userId, name]
        );
        const sessionToken = randomToken(48);
        await pool.query(
          "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1,$2,now() + interval '30 days')",
          [userId, sha256(sessionToken)]
        );
        return json(request, { user: { id: userId, username: name, global_name: name, avatar: null } }, 201, {
          "set-cookie": cookie(COOKIE_NAME, sessionToken, SESSION_DAYS * 86400)
        });
      }

      if (method === "POST" && path === "/auth/discord/disconnect") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        const stored = await pool.query("SELECT discord_oauth_token FROM users WHERE discord_user_id=$1", [auth.user.discord_user_id]);
        if (stored.rows[0]?.discord_oauth_token) {
          try {
            const token = decryptOAuthToken(stored.rows[0].discord_oauth_token);
            await fetch("https://discord.com/api/oauth2/token/revoke", {
              method: "POST",
              headers: { "content-type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                client_id: process.env.DISCORD_CLIENT_ID || "",
                client_secret: process.env.DISCORD_CLIENT_SECRET || "",
                token: token.refresh_token || token.access_token || ""
              })
            });
          } catch (error) { console.warn("Discord OAuth revocation failed", error?.message || String(error)); }
        }
        await pool.query("UPDATE users SET discord_account_id=NULL,managed_guilds='[]'::jsonb,discord_oauth_token=NULL,discord_token_expires_at=NULL,updated_at=now() WHERE discord_user_id=$1", [auth.user.discord_user_id]);
        return json(request, { ok: true, message: "Discord disconnected. Your templates and server configurations were kept." });
      }

      if (method === "POST" && path === "/auth/logout") {
        const token = cookieValue(request, COOKIE_NAME);
        if (token) await pool.query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
        return json(request, { ok: true }, 200, { "set-cookie": cookie(COOKIE_NAME, "", 0) });
      }

      if (method === "GET" && path === "/api/me") {
        const user = await currentUser(request);
        return json(request, { user: user ? publicUser(user) : null });
      }

      if (method === "GET" && path === "/api/templates") {
        const category = url.searchParams.get("category");
        const query = (url.searchParams.get("q") || "").trim().slice(0, 80);
        const limit = Math.max(1, Math.min(40, Number(url.searchParams.get("limit") || 24)));
        const params = [];
        let where = "WHERE t.visibility='public' AND t.status='active' AND t.published_at IS NOT NULL";
        if (category && category !== "all" && CATEGORIES.has(category)) {
          params.push(category); where += " AND t.category=$" + params.length;
        }
        if (query) {
          params.push("%" + query.replace(/[\\%_]/g, "\\$&") + "%");
          where += " AND (t.title ILIKE $" + params.length + " OR t.content->>'title' ILIKE $" + params.length + ")";
        }
        params.push(limit);
        const result = await pool.query(
          TEMPLATE_SELECT + where + " ORDER BY t.published_at DESC LIMIT $" + params.length,
          params
        );
        return json(request, { templates: result.rows.map((row) => safeTemplate(row)) });
      }

      if (method === "GET" && path === "/api/templates/mine") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        const result = await pool.query(
          TEMPLATE_SELECT + "WHERE t.owner_id=$1 AND t.status='active' ORDER BY t.updated_at DESC LIMIT 100",
          [auth.user.discord_user_id]
        );
        return json(request, { templates: result.rows.map((row) => safeTemplate(row)) });
      }

      if (method === "GET" && path === "/api/templates/code") {
        const code = normalizeCode(url.searchParams.get("code"));
        if (!/^NIGHT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/.test(code)) return fail(request, 400, "invalid_code", "Enter a valid Nights template code.");
        const result = await pool.query(
          TEMPLATE_SELECT + "WHERE t.share_code=$1 AND t.status='active' AND t.visibility IN ('public','unlisted')",
          [code]
        );
        if (!result.rowCount) return fail(request, 404, "template_not_found", "We couldn't find that template.");
        return json(request, { template: safeTemplate(result.rows[0]) });
      }

      if (method === "POST" && path === "/api/templates") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        if (!(await rateLimit(request, "template_create", auth.user.discord_user_id, 30, 3600))) return fail(request, 429, "rate_limited", "You've created too many templates recently.");
        const body = await readBody(request);
        const content = validEmbed(body.content);
        const title = validTemplateTitle(body.title);
        const category = CATEGORIES.has(body.category) ? body.category : "other";
        const visibility = VISIBILITIES.has(body.visibility) ? body.visibility : "private";
        if (!content || !title) return fail(request, 400, "invalid_template", "Add a title and valid embed content before saving.");
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const code = visibility === "private" ? null : await createShareCode(client);
          const result = await client.query(
            "INSERT INTO templates (owner_id,title,category,visibility,status,share_code,content,published_at,show_creator) " +
            "VALUES ($1,$2,$3,$4,'active',$5,$6,$7,$8) RETURNING *",
            [auth.user.discord_user_id, title, category, visibility, code, JSON.stringify(content), visibility === "public" ? new Date() : null, body.show_creator !== false]
          );
          await client.query("COMMIT");
          return json(request, { template: { ...templateDto(result.rows[0]), creator: auth.user.username, creator_id: auth.user.discord_user_id, likes: 0, liked: false } }, 201);
        } catch (error) {
          await client.query("ROLLBACK").catch(() => {}); throw error;
        } finally { client.release(); }
      }

      const templateMatch = path.match(/^\/api\/templates\/([0-9a-f-]{36})$/i);
      if (templateMatch && method === "GET") {
        const user = await currentUser(request);
        const result = await pool.query(
          TEMPLATE_SELECT + "WHERE t.id=$1 AND t.status='active' AND (t.visibility='public' OR t.owner_id=$2)",
          [templateMatch[1], user?.discord_user_id || ""]
        );
        if (!result.rowCount) return fail(request, 404, "template_not_found", "Template not found.");
        return json(request, { template: safeTemplate(result.rows[0]) });
      }

      if (templateMatch && method === "PATCH") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        const body = await readBody(request);
        const content = validEmbed(body.content);
        const title = validTemplateTitle(body.title);
        if (!content || !title) return fail(request, 400, "invalid_template", "Add a title and valid embed content before saving.");
        const category = CATEGORIES.has(body.category) ? body.category : "other";
        const visibility = VISIBILITIES.has(body.visibility) ? body.visibility : "private";
        const result = await pool.query(
          "UPDATE templates SET title=$1,category=$2,visibility=$3,share_code=CASE WHEN $3='private' THEN NULL WHEN share_code IS NULL THEN $4 ELSE share_code END," +
          "published_at=CASE WHEN $3='public' THEN COALESCE(published_at,now()) ELSE NULL END,content=$5,show_creator=$6,updated_at=now() " +
          "WHERE id=$7 AND owner_id=$8 AND status='active' RETURNING *",
          [title, category, visibility, visibility === "private" ? null : await createShareCode(pool), JSON.stringify(content), body.show_creator !== false, templateMatch[1], auth.user.discord_user_id]
        );
        if (!result.rowCount) return fail(request, 404, "template_not_found", "Template not found.");
        return json(request, { template: { ...templateDto(result.rows[0]), creator: auth.user.username, creator_id: auth.user.discord_user_id } });
      }

      if (templateMatch && method === "DELETE") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        const result = await pool.query(
          "DELETE FROM templates WHERE id=$1 AND owner_id=$2 RETURNING id",
          [templateMatch[1], auth.user.discord_user_id]
        );
        if (!result.rowCount) return fail(request, 404, "template_not_found", "Template not found.");
        return json(request, { ok: true });
      }

      const importCodeMatch = path.match(/^\/api\/templates\/code\/(NIGHT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8})\/import$/i);
      const importIdMatch = path.match(/^\/api\/templates\/([0-9a-f-]{36})\/import$/i);
      if ((importCodeMatch || importIdMatch) && method === "POST") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        if (!(await rateLimit(request, "template_import", auth.user.discord_user_id, 60, 3600))) return fail(request, 429, "rate_limited", "You've imported too many templates recently.");
        const lookup = importCodeMatch
          ? await pool.query("SELECT * FROM templates WHERE share_code=$1 AND status='active' AND visibility IN ('public','unlisted')", [importCodeMatch[1].toUpperCase()])
          : await pool.query("SELECT * FROM templates WHERE id=$1 AND status='active' AND (visibility='public' OR owner_id=$2)", [importIdMatch[1], auth.user.discord_user_id]);
        if (!lookup.rowCount) return fail(request, 404, "template_not_found", "This template is unavailable or private.");
        const source = lookup.rows[0];
        const copyTitle = source.title.slice(0, 76) + " (Copy)";
        const result = await pool.query(
          "INSERT INTO templates (owner_id,title,category,visibility,status,content,source_template_id,source_creator_id,source_credit_state,show_creator) " +
          "VALUES ($1,$2,$3,'private','active',$4,$5,$6,$7,true) RETURNING *",
          [auth.user.discord_user_id, copyTitle, source.category, JSON.stringify(source.content), source.id, source.owner_id, source.show_creator ? "credited" : "community_creator"]
        );
        return json(request, { template: { ...templateDto(result.rows[0]), creator: auth.user.username, creator_id: auth.user.discord_user_id, likes: 0, liked: false } }, 201);
      }

      const likeMatch = path.match(/^\/api\/templates\/([0-9a-f-]{36})\/like$/i);
      if (likeMatch && method === "POST") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const exists = await client.query("SELECT id FROM templates WHERE id=$1 AND visibility='public' AND status='active' FOR UPDATE", [likeMatch[1]]);
          if (!exists.rowCount) { await client.query("ROLLBACK"); return fail(request, 404, "template_not_found", "Template not found."); }
          const deleted = await client.query("DELETE FROM template_likes WHERE template_id=$1 AND user_id=$2 RETURNING template_id", [likeMatch[1], auth.user.discord_user_id]);
          let liked = false;
          if (!deleted.rowCount) {
            await client.query("INSERT INTO template_likes (template_id,user_id) VALUES ($1,$2)", [likeMatch[1], auth.user.discord_user_id]);
            liked = true;
          }
          const count = await client.query("SELECT count(*)::int AS likes FROM template_likes WHERE template_id=$1", [likeMatch[1]]);
          await client.query("COMMIT");
          return json(request, { liked, likes: count.rows[0].likes });
        } catch (error) { await client.query("ROLLBACK").catch(() => {}); throw error; }
        finally { client.release(); }
      }

      const reportMatch = path.match(/^\/api\/templates\/([0-9a-f-]{36})\/report$/i);
      if (reportMatch && method === "POST") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        if (!(await rateLimit(request, "template_report", auth.user.discord_user_id, 10, 86400))) return fail(request, 429, "rate_limited", "You've submitted too many reports recently.");
        const body = await readBody(request);
        if (!REPORT_REASONS.has(body.reason)) return fail(request, 400, "invalid_reason", "Choose a valid report reason.");
        const exists = await pool.query("SELECT id FROM templates WHERE id=$1 AND visibility IN ('public','unlisted') AND status='active'", [reportMatch[1]]);
        if (!exists.rowCount) return fail(request, 404, "template_not_found", "Template not found.");
        await pool.query(
          "INSERT INTO template_reports (template_id,reporter_id,reason,details) VALUES ($1,$2,$3,$4) ON CONFLICT (template_id,reporter_id) DO NOTHING",
          [reportMatch[1], auth.user.discord_user_id, body.reason, typeof body.details === "string" ? body.details.slice(0, 1000) : null]
        );
        return json(request, { ok: true });
      }

      if (method === "DELETE" && path === "/api/account") {
        const auth = await requireUser(request); if (auth.error) return auth.error;
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query("UPDATE templates SET source_creator_id=NULL,source_credit_state='community_creator' WHERE source_creator_id=$1", [auth.user.discord_user_id]);
          await client.query("DELETE FROM users WHERE discord_user_id=$1", [auth.user.discord_user_id]);
          await client.query("COMMIT");
          return json(request, { ok: true }, 200, { "set-cookie": cookie(COOKIE_NAME, "", 0) });
        } catch (error) { await client.query("ROLLBACK").catch(() => {}); throw error; }
        finally { client.release(); }
      }

      return fail(request, 404, "not_found", "That API route does not exist.");
    } catch (error) {
      if (error?.status) return fail(request, error.status, "invalid_request", error.message);
      console.error("CreMbed API request failed", { path, method, error: error?.message || String(error) });
      return fail(request, 500, "internal_error", "Something went wrong. Please try again.");
    }
  }
};

import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 4,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: { rejectUnauthorized: true }
});
const APP_ORIGIN = process.env.APP_ORIGIN || "https://nights.run.place";

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": APP_ORIGIN,
      "access-control-allow-credentials": "true",
      "vary": "Origin"
    }
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": APP_ORIGIN,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
          "access-control-allow-headers": "content-type"
        }
      });
    }
    if (request.method === "GET" && url.pathname === "/health") {
      try {
        await pool.query("SELECT 1");
        return response({ ok: true, service: "nights-crembed-api", database: "connected", version: 1 });
      } catch (error) {
        console.error("Database health check failed", error);
        return response({ ok: false, service: "nights-crembed-api", database: "unavailable" }, 503);
      }
    }
    if (url.pathname.startsWith("/auth/discord")) {
      return response({ error: "Discord OAuth is not configured yet." }, 503);
    }
    return response({ error: "Route not implemented yet." }, 501);
  }
};

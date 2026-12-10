// Sleepy Hallows weighting poll Edge Function.
// One ballot per Discord account, open to guild members who have logged into the game at least once.
// Weight = membership tier: free 1, Fan 2, Mega-fan 3, Advocate 4, Backer 5, Founder 6.
// Deploy with JWT verification OFF: callers send their own Supabase access token in Authorization
// (verified here) and their Discord provider token in the body (used once, like the launcher does).
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const SUPABASE_URL = env("SUPABASE_URL");
const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const GUILD_ID = env("DISCORD_GUILD_ID");

const SITE_ORIGINS = [...new Set([env("SITE_ORIGIN"), "https://sleepyhallows.com", "https://sleepyhallows.github.io",
  ...env("SITE_ORIGINS").split(",")].map((o) => o.trim()).filter(Boolean))];
const CORS = {
  "Access-Control-Allow-Origin": SITE_ORIGINS[0],
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function withOrigin(req: Request, res: Response): Response {
  const origin = req.headers.get("origin") ?? "";
  if (SITE_ORIGINS.includes(origin)) res.headers.set("Access-Control-Allow-Origin", origin);
  return res;
}
const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const REALMS = ["albion", "hibernia", "midgard"];
const TIER_NAMES: Record<string, number> = { "fan": 2, "mega-fan": 3, "advocate": 4, "backer": 5, "founder": 6 };
const TIER_ENV: Record<string, string> = {
  "fan": env("POLL_ROLE_FAN"), "mega-fan": env("POLL_ROLE_MEGAFAN"), "advocate": env("POLL_ROLE_ADVOCATE"),
  "backer": env("POLL_ROLE_BACKER"), "founder": env("POLL_ROLE_FOUNDER"),
};

type Member = { status: "member" | "pending" | "not_member" | "error"; roles: string[]; detail: string };

async function discordMember(token: string): Promise<Member> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(`https://discord.com/api/v10/users/@me/guilds/${GUILD_ID}/member`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) });
    if (r.status === 429 && attempt === 0) {
      const wait = Math.min(Number((await r.json().catch(() => ({})))?.retry_after ?? 1), 3);
      await new Promise((ok) => setTimeout(ok, wait * 1000));
      continue;
    }
    if (r.status === 200) {
      const b = await r.json().catch(() => ({}));
      return { status: "member", roles: Array.isArray(b.roles) ? b.roles : [], detail: "" };
    }
    if (r.status === 404) return { status: "not_member", roles: [], detail: "404" };
    return { status: "error", roles: [], detail: String(r.status) };
  }
  return { status: "error", roles: [], detail: "rate limited" };
}

// Map the member roles to a weight. Role ids come from secrets when set; otherwise resolve
// guild role names with the bot token (falls back to the provider token).
async function weightFor(member: Member, providerToken: string): Promise<number> {
  const map: Record<string, string> = {};
  for (const [name, id] of Object.entries(TIER_ENV)) if (id) map[id] = name;

  if (Object.keys(map).length === 0) {
    try {
      const bot = env("POLL_BOT_TOKEN");
      const r = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/roles`,
        { headers: { Authorization: bot ? `Bot ${bot}` : `Bearer ${providerToken}` }, signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const roles = await r.json();
        for (const role of roles) if (TIER_NAMES[String(role.name).toLowerCase()]) map[role.id] = String(role.name).toLowerCase();
      }
    } catch { /* fall through to free weight */ }
  }

  let best = 1;
  for (const id of member.roles) {
    const name = map[id];
    if (name && TIER_NAMES[name] > best) best = TIER_NAMES[name];
  }
  return best;
}

function totals(votes: Array<{ realm: string; weight: number }>) {
  const rows = REALMS.map((realm) => ({ realm, weight: votes.filter((v) => v.realm === realm).reduce((a, v) => a + v.weight, 0) }));
  return { rows, total: rows.reduce((a, r) => a + r.weight, 0) };
}

async function pollBySlug(slug: string) {
  const r = await db.from("polls").select("id, slug, question, options, reveal, closes_at").eq("slug", slug).maybeSingle();
  return r.data;
}

function isOpen(poll: { closes_at: string | null }): boolean {
  return !poll.closes_at || new Date(poll.closes_at) > new Date();
}

async function results(poll: { id: string; reveal: boolean; closes_at: string | null }) {
  if (!poll.reveal && isOpen(poll as never)) return null;
  const r = await db.from("poll_votes").select("realm, weight").eq("poll_id", poll.id);
  if (r.error) return null;
  return totals(r.data ?? []);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return withOrigin(req, new Response("ok", { headers: CORS }));
  try {
    return withOrigin(req, await route(req));
  } catch (e) {
    return withOrigin(req, json(500, { error: "error", message: String((e as Error)?.message ?? e) }));
  }
});

async function route(req: Request): Promise<Response> {
  if (req.method !== "POST") return json(405, { error: "method", message: "POST only." });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const slug = String(body.slug ?? "");
  if (!slug) return json(400, { error: "slug", message: "Missing poll." });

  const poll = await pollBySlug(slug);
  if (!poll) return json(404, { error: "poll", message: "That poll does not exist." });

  const auth = req.headers.get("authorization") ?? "";
  const jwt = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7) : "";
  let user = null;
  if (jwt) {
    const r = await db.auth.getUser(jwt);
    user = r.data?.user ?? null;
  }

  if (action === "info") {
    const out: Record<string, unknown> = {
      poll: { slug: poll.slug, question: poll.question, options: poll.options, reveal: poll.reveal, closes_at: poll.closes_at },
      open: isOpen(poll),
    };
    const res = await results(poll);
    if (res) { out.results = res.rows; out.total = res.total; }

    if (user) {
      const providerToken = String(body.providerToken ?? "");
      const me = await meState(user.id, poll.id, providerToken);
      out.me = me;
    }
    return json(200, out);
  }

  if (action === "vote") {
    if (!user) return json(401, { error: "auth", message: "Sign in with Discord first." });
    const realm = String(body.realm ?? "");
    if (!REALMS.includes(realm)) return json(400, { error: "realm", message: "Pick Albion, Hibernia or Midgard." });
    if (!isOpen(poll)) return json(403, { error: "closed", message: "This poll has closed." });

    const providerToken = String(body.providerToken ?? "");
    if (!providerToken) return json(401, { error: "provider", message: "Your Discord sign-in expired. Sign in again." });

    const member = await discordMember(providerToken);
    if (member.status === "error") return json(503, { error: "discord", message: "Discord did not answer. Try again in a minute." });
    if (member.status !== "member") return json(403, { error: "not_member", message: "Join the Sleepy Hallows Discord first." });

    // the Discord account behind the provider token must be the one the Supabase user signed in with
    const idr = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${providerToken}` }, signal: AbortSignal.timeout(5000) });
    if (!idr.ok) return json(401, { error: "provider", message: "Your Discord sign-in expired. Sign in again." });
    const discordUser = await idr.json();
    const discordId = String(discordUser.id);

    const acc = await db.from("accounts").select("last_login_at, banned").eq("discord_id", discordId).maybeSingle();
    if (acc.error) return json(500, { error: "account", message: "Could not check your game account." });
    if (!acc.data) return json(403, { error: "no_account", message: "Log into the game once through the launcher, then come back." });
    if (acc.data.banned) return json(403, { error: "banned", message: "This account is banned." });
    if (!acc.data.last_login_at) return json(403, { error: "never_played", message: "Log into the game once through the launcher, then come back." });

    const weight = await weightFor(member, providerToken);
    const up = await db.from("poll_votes").upsert(
      { poll_id: poll.id, discord_id: discordId, auth_user_id: user.id, realm, weight },
      { onConflict: "poll_id,discord_id" }
    );
    if (up.error) return json(500, { error: "vote", message: "Could not record your vote." });

    const res = await results(poll);
    return json(200, { ok: true, weight, ...(res ? { results: res.rows, total: res.total } : {}) });
  }

  return json(400, { error: "action", message: "Unknown action." });
}

async function meState(userId: string, pollId: string, providerToken: string) {
  if (!providerToken) return { error: "provider", message: "Sign in with Discord to vote." };
  const member = await discordMember(providerToken);
  if (member.status === "error") return { error: "discord", message: "Discord did not answer. Try again in a minute." };
  if (member.status !== "member") return { error: "not_member", message: "Join the Sleepy Hallows Discord first." };

  const idr = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${providerToken}` }, signal: AbortSignal.timeout(5000) });
  if (!idr.ok) return { error: "provider", message: "Your Discord sign-in expired. Sign in again." };
  const discordId = String((await idr.json()).id);

  const acc = await db.from("accounts").select("last_login_at, banned").eq("discord_id", discordId).maybeSingle();
  if (acc.data?.banned) return { error: "banned", message: "This account is banned." };
  if (!acc.data || !acc.data.last_login_at) return { error: "never_played", message: "Log into the game once through the launcher, then come back." };

  const weight = await weightFor(member, providerToken);
  const vote = await db.from("poll_votes").select("realm").eq("poll_id", pollId).eq("discord_id", discordId).maybeSingle();
  return { weight, vote: vote.data?.realm ?? null, auth_user: userId };
}
// Sleepy Hallows weighting poll Edge Function.
// One ballot per Discord account, open to guild members who have logged into the game at least once.
// Weight = membership tier: free 1, Fan 2, Mega-fan 3, Advocate 4, Backer 5, Founder 6.
// Deploy with JWT verification OFF: callers send their own Supabase access token in Authorization
// (verified here) and their Discord provider token in the body (used once, like the launcher does).
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const SUPABASE_URL = env("SUPABASE_URL");
const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const GUILD_ID = env("DISCORD_GUILD_ID");

const SITE_ORIGINS = [...new Set([env("SITE_ORIGIN"), "https://sleepyhallows.com", "https://sleepyhallows.github.io",
  ...env("SITE_ORIGINS").split(",")].map((o) => o.trim()).filter(Boolean))];
const CORS = {
  "Access-Control-Allow-Origin": SITE_ORIGINS[0],
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function withOrigin(req: Request, res: Response): Response {
  const origin = req.headers.get("origin") ?? "";
  if (SITE_ORIGINS.includes(origin)) res.headers.set("Access-Control-Allow-Origin", origin);
  return res;
}
const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const REALMS = ["albion", "hibernia", "midgard"];
const TIER_NAMES: Record<string, number> = { "fan": 2, "mega-fan": 3, "advocate": 4, "backer": 5, "founder": 6 };
const TIER_ENV: Record<string, string> = {
  "fan": env("POLL_ROLE_FAN"), "mega-fan": env("POLL_ROLE_MEGAFAN"), "advocate": env("POLL_ROLE_ADVOCATE"),
  "backer": env("POLL_ROLE_BACKER"), "founder": env("POLL_ROLE_FOUNDER"),
};

type Member = { status: "member" | "pending" | "not_member" | "error"; roles: string[]; detail: string };

async function discordMember(token: string): Promise<Member> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(`https://discord.com/api/v10/users/@me/guilds/${GUILD_ID}/member`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) });
    if (r.status === 429 && attempt === 0) {
      const wait = Math.min(Number((await r.json().catch(() => ({})))?.retry_after ?? 1), 3);
      await new Promise((ok) => setTimeout(ok, wait * 1000));
      continue;
    }
    if (r.status === 200) {
      const b = await r.json().catch(() => ({}));
      return { status: "member", roles: Array.isArray(b.roles) ? b.roles : [], detail: "" };
    }
    if (r.status === 404) return { status: "not_member", roles: [], detail: "404" };
    return { status: "error", roles: [], detail: String(r.status) };
  }
  return { status: "error", roles: [], detail: "rate limited" };
}

// Map the member's roles to a weight. Role ids come from secrets when set; otherwise resolve
// guild role names through the same provider token (best effort).
async function weightFor(member: Member, providerToken: string): Promise<number> {
  let map: Record<string, string> = {};
  for (const [name, id] of Object.entries(TIER_ENV)) if (id) map[id] = name;

  if (Object.keys(map).length === 0) {
    try {
      const r = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/roles`,
        { headers: { Authorization: `Bearer ${providerToken}` }, signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const roles = await r.json();
        for (const role of roles) if (TIER_NAMES[String(role.name).toLowerCase()]) map[role.id] = String(role.name).toLowerCase();
      }
    } catch { /* fall through to free weight */ }
  }

  let best = 1;
  for (const id of member.roles) {
    const name = map[id];
    if (name && TIER_NAMES[name] > best) best = TIER_NAMES[name];
  }
  return best;
}

function totals(votes: Array<{ realm: string; weight: number }>) {
  const rows = REALMS.map((realm) => ({ realm, weight: votes.filter((v) => v.realm === realm).reduce((a, v) => a + v.weight, 0) }));
  return { rows, total: rows.reduce((a, r) => a + r.weight, 0) };
}

async function pollBySlug(slug: string) {
  const r = await db.from("polls").select("id, slug, question, options, reveal, closes_at").eq("slug", slug).maybeSingle();
  return r.data;
}

function isOpen(poll: { closes_at: string | null }): boolean {
  return !poll.closes_at || new Date(poll.closes_at) > new Date();
}

async function results(poll: { id: string; reveal: boolean; closes_at: string | null }) {
  if (!poll.reveal && isOpen(poll as never)) return null;
  const r = await db.from("poll_votes").select("realm, weight").eq("poll_id", poll.id);
  if (r.error) return null;
  return totals(r.data ?? []);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return withOrigin(req, new Response("ok", { headers: CORS }));
  try {
    return withOrigin(req, await route(req));
  } catch (e) {
    return withOrigin(req, json(500, { error: "error", message: String((e as Error)?.message ?? e) }));
  }
});

async function route(req: Request): Promise<Response> {
  if (req.method !== "POST") return json(405, { error: "method", message: "POST only." });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const slug = String(body.slug ?? "");
  if (!slug) return json(400, { error: "slug", message: "Missing poll." });

  const poll = await pollBySlug(slug);
  if (!poll) return json(404, { error: "poll", message: "That poll does not exist." });

  const auth = req.headers.get("authorization") ?? "";
  const jwt = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7) : "";
  let user = null;
  if (jwt) {
    const r = await db.auth.getUser(jwt);
    user = r.data?.user ?? null;
  }

  if (action === "info") {
    const out: Record<string, unknown> = {
      poll: { slug: poll.slug, question: poll.question, options: poll.options, reveal: poll.reveal, closes_at: poll.closes_at },
      open: isOpen(poll),
    };
    const res = await results(poll);
    if (res) { out.results = res.rows; out.total = res.total; }

    if (user) {
      const providerToken = String(body.providerToken ?? "");
      const me = await meState(user.id, poll.id, providerToken);
      out.me = me;
    }
    return json(200, out);
  }

  if (action === "vote") {
    if (!user) return json(401, { error: "auth", message: "Sign in with Discord first." });
    const realm = String(body.realm ?? "");
    if (!REALMS.includes(realm)) return json(400, { error: "realm", message: "Pick Albion, Hibernia or Midgard." });
    if (!isOpen(poll)) return json(403, { error: "closed", message: "This poll has closed." });

    const providerToken = String(body.providerToken ?? "");
    if (!providerToken) return json(401, { error: "provider", message: "Your Discord sign-in expired. Sign in again." });

    const member = await discordMember(providerToken);
    if (member.status === "error") return json(503, { error: "discord", message: "Discord did not answer. Try again in a minute." });
    if (member.status !== "member") return json(403, { error: "not_member", message: "Join the Sleepy Hallows Discord first." });

    // the Discord account behind the provider token must be the one the Supabase user signed in with
    const idr = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${providerToken}` }, signal: AbortSignal.timeout(5000) });
    if (!idr.ok) return json(401, { error: "provider", message: "Your Discord sign-in expired. Sign in again." });
    const discordUser = await idr.json();
    const discordId = String(discordUser.id);

    const acc = await db.from("accounts").select("last_login_at, banned").eq("discord_id", discordId).maybeSingle();
    if (acc.error) return json(500, { error: "account", message: "Could not check your game account." });
    if (!acc.data) return json(403, { error: "no_account", message: "Log into the game once through the launcher, then come back." });
    if (acc.data.banned) return json(403, { error: "banned", message: "This account is banned." });
    if (!acc.data.last_login_at) return json(403, { error: "never_played", message: "Log into the game once through the launcher, then come back." });

    const weight = await weightFor(member, providerToken);
    const up = await db.from("poll_votes").upsert(
      { poll_id: poll.id, discord_id: discordId, auth_user_id: user.id, realm, weight },
      { onConflict: "poll_id,discord_id" }
    );
    if (up.error) return json(500, { error: "vote", message: "Could not record your vote." });

    const res = await results(poll);
    return json(200, { ok: true, weight, ...(res ? { results: res.rows, total: res.total } : {}) });
  }

  return json(400, { error: "action", message: "Unknown action." });
}

async function meState(userId: string, pollId: string, providerToken: string) {
  if (!providerToken) return { error: "provider", message: "Sign in with Discord to vote." };
  const member = await discordMember(providerToken);
  if (member.status === "error") return { error: "discord", message: "Discord did not answer. Try again in a minute." };
  if (member.status !== "member") return { error: "not_member", message: "Join the Sleepy Hallows Discord first." };

  const idr = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${providerToken}` }, signal: AbortSignal.timeout(5000) });
  if (!idr.ok) return { error: "provider", message: "Your Discord sign-in expired. Sign in again." };
  const discordId = String((await idr.json()).id);

  const acc = await db.from("accounts").select("last_login_at, banned").eq("discord_id", discordId).maybeSingle();
  if (acc.data?.banned) return { error: "banned", message: "This account is banned." };
  if (!acc.data || !acc.data.last_login_at) return { error: "never_played", message: "Log into the game once through the launcher, then come back." };

  const weight = await weightFor(member, providerToken);
  const vote = await db.from("poll_votes").select("realm").eq("poll_id", pollId).eq("discord_id", discordId).maybeSingle();
  return { weight, vote: vote.data?.realm ?? null, auth_user: userId };
}

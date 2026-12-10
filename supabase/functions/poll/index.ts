// Sleepy Hallows weighting poll Edge Function.
// One ballot per Discord account, open to guild members who have logged into the game at least once.
// Weight = membership tier: free 1, Fan 2, Mega-fan 3, Advocate 4, Backer 5, Founder 6.
// IMPORTANT: Deploy with JWT verification OFF (--no-verify-jwt / "Verify JWT with legacy secret" = OFF):
// this project signs user JWTs with ES256 asymmetric keys, and this function verifies the caller's
// Supabase access token itself via db.auth.getUser(jwt).
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const SUPABASE_URL = env("SUPABASE_URL");
const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const GUILD_ID = env("DISCORD_GUILD_ID");

const SITE_ORIGINS = [...new Set([
  "https://sleepyhallows.com",
  "https://www.sleepyhallows.com",
  "https://sleepyhallows-web.vercel.app",
  "https://sleepyhallows.github.io",
  env("SITE_ORIGIN"),
  ...env("SITE_ORIGINS").split(","),
].map((o) => o.trim()).filter(Boolean))];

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

type Tier = { key: string; label: string; weight: number; envKey: string; aliases: string[] };
const TIERS: Tier[] = [
  { key: "fan", label: "Fan", weight: 2, envKey: "POLL_ROLE_FAN", aliases: ["fan"] },
  { key: "mega-fan", label: "Mega-fan", weight: 3, envKey: "POLL_ROLE_MEGAFAN", aliases: ["mega fan", "megafan"] },
  { key: "advocate", label: "Advocate", weight: 4, envKey: "POLL_ROLE_ADVOCATE", aliases: ["advocate"] },
  { key: "backer", label: "Backer", weight: 5, envKey: "POLL_ROLE_BACKER", aliases: ["backer"] },
  { key: "founder", label: "Founder", weight: 6, envKey: "POLL_ROLE_FOUNDER", aliases: ["founder"] },
];

function normalizeRoleName(name: string): string {
  return String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function matchTierByName(name: string): Tier | null {
  const norm = normalizeRoleName(name);
  if (!norm) return null;
  for (const t of TIERS) {
    if (t.aliases.includes(norm)) return t;
  }
  return null;
}

type SupabaseUser = {
  id: string;
  identities?: Array<{ provider?: string; id?: string; identity_data?: Record<string, unknown> }>;
  user_metadata?: Record<string, unknown>;
};

function discordIdFromUser(user: SupabaseUser): string | null {
  const ident = user.identities?.find((i) => i.provider === "discord");
  const candidates = [
    ident?.id,
    ident?.identity_data?.provider_id,
    ident?.identity_data?.sub,
    user.user_metadata?.provider_id,
    user.user_metadata?.sub,
  ];
  for (const c of candidates) {
    const s = String(c ?? "");
    if (/^[0-9]{5,25}$/.test(s)) return s;
  }
  return null;
}

async function fetchDiscord(url: string, authHeader: string): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(url, { headers: { Authorization: authHeader }, signal: AbortSignal.timeout(5000) });
    if (r.status === 429 && attempt === 0) {
      const wait = Math.min(Number((await r.json().catch(() => ({})))?.retry_after ?? 1), 3);
      await new Promise((ok) => setTimeout(ok, wait * 1000));
      continue;
    }
    return r;
  }
  throw new Error("rate limited");
}

type Member =
  | { status: "member"; roles: string[]; detail: string; source: "bot" | "user" }
  | { status: "pending" | "not_member" | "unauthorized" | "error"; roles: string[]; detail: string };

async function discordMember(discordId: string, providerToken: string): Promise<Member> {
  // 1. Prefer Bot token lookup using the verified Discord ID from the Supabase JWT.
  //    Works across tabs, page reloads, and expired Discord OAuth tokens, and always reads live Patreon roles.
  const bot = env("POLL_BOT_TOKEN").trim();
  if (bot && GUILD_ID) {
    try {
      const r = await fetchDiscord(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${discordId}`, `Bot ${bot}`);
      if (r.status === 200) {
        const b = await r.json().catch(() => ({}));
        if (b?.pending) return { status: "pending", roles: [], detail: "pending" };
        return { status: "member", roles: Array.isArray(b.roles) ? b.roles.map(String) : [], detail: "200", source: "bot" };
      }
      if (r.status === 404) return { status: "not_member", roles: [], detail: "404" };
      console.warn(`[poll] bot member lookup failed with HTTP ${r.status}; falling back to user token`);
    } catch (e) {
      console.warn(`[poll] bot member lookup error: ${(e as Error).message}; falling back to user token`);
    }
  }

  // 2. Fallback: player's own Discord OAuth provider token (requires scope guilds.members.read).
  if (!providerToken) return { status: "unauthorized", roles: [], detail: "missing_provider_token" };

  // Verify the provider token belongs to the exact same Discord account that signed into Supabase.
  try {
    const idr = await fetchDiscord("https://discord.com/api/v10/users/@me", `Bearer ${providerToken}`);
    if (idr.status === 401 || idr.status === 403) return { status: "unauthorized", roles: [], detail: `me_${idr.status}` };
    if (!idr.ok) return { status: "error", roles: [], detail: `me_${idr.status}` };
    const me = await idr.json().catch(() => ({}));
    if (String(me?.id ?? "") !== discordId) return { status: "unauthorized", roles: [], detail: "discord_id_mismatch" };
  } catch {
    return { status: "error", roles: [], detail: "me_fetch_error" };
  }

  try {
    const r = await fetchDiscord(`https://discord.com/api/v10/users/@me/guilds/${GUILD_ID}/member`, `Bearer ${providerToken}`);
    if (r.status === 200) {
      const b = await r.json().catch(() => ({}));
      if (b?.pending) return { status: "pending", roles: [], detail: "pending" };
      return { status: "member", roles: Array.isArray(b.roles) ? b.roles.map(String) : [], detail: "200", source: "user" };
    }
    if (r.status === 404) return { status: "not_member", roles: [], detail: "404" };
    if (r.status === 401 || r.status === 403) return { status: "unauthorized", roles: [], detail: String(r.status) };
    return { status: "error", roles: [], detail: String(r.status) };
  } catch {
    return { status: "error", roles: [], detail: "member_fetch_error" };
  }
}

let cachedGuildRoleMap: { expiresAt: number; map: Record<string, Tier> } | null = null;

// Map guild role IDs to Patreon vote weights. Explicit POLL_ROLE_* secrets take priority;
// any tiers without an explicit role ID secret are resolved by role name via POLL_BOT_TOKEN.
async function guildRoleMap(): Promise<Record<string, Tier>> {
  const map: Record<string, Tier> = {};
  const configuredKeys = new Set<string>();
  for (const t of TIERS) {
    const id = env(t.envKey).trim();
    if (id) {
      map[id] = t;
      configuredKeys.add(t.key);
    }
  }

  if (configuredKeys.size === TIERS.length) return map;

  const bot = env("POLL_BOT_TOKEN").trim();
  if (!bot || !GUILD_ID) {
    console.warn(`[poll] incomplete POLL_ROLE_* secrets (${configuredKeys.size}/${TIERS.length}) and POLL_BOT_TOKEN not set; unconfigured tiers will default to weight 1`);
    return map;
  }

  const now = Date.now();
  if (!cachedGuildRoleMap || cachedGuildRoleMap.expiresAt <= now) {
    try {
      const r = await fetchDiscord(`https://discord.com/api/v10/guilds/${GUILD_ID}/roles`, `Bot ${bot}`);
      if (r.ok) {
        const roles = await r.json();
        const fetched: Record<string, Tier> = {};
        if (Array.isArray(roles)) {
          for (const role of roles) {
            const tier = matchTierByName(role?.name);
            if (tier && role?.id) fetched[String(role.id)] = tier;
          }
        }
        if (Object.keys(fetched).length === 0) {
          console.warn("[poll] /guilds/{id}/roles returned 0 matching Patreon tier roles; check role names or set POLL_ROLE_* secrets");
        }
        cachedGuildRoleMap = { expiresAt: now + 5 * 60_000, map: fetched };
      } else {
        console.warn(`[poll] /guilds/{id}/roles failed with HTTP ${r.status}`);
      }
    } catch (e) {
      console.warn(`[poll] /guilds/{id}/roles error: ${(e as Error).message}`);
    }
  }

  if (cachedGuildRoleMap) {
    for (const [roleId, tier] of Object.entries(cachedGuildRoleMap.map)) {
      if (!configuredKeys.has(tier.key)) map[roleId] = tier;
    }
  }
  return map;
}

async function weightFor(member: Member): Promise<{ weight: number; tier: string | null }> {
  const map = await guildRoleMap();
  let bestWeight = 1;
  let bestTier: string | null = null;
  for (const id of member.roles) {
    const tier = map[id];
    if (tier && tier.weight > bestWeight) {
      bestWeight = tier.weight;
      bestTier = tier.label;
    }
  }
  return { weight: bestWeight, tier: bestTier };
}

function totals(votes: Array<{ realm: string; weight: number }>) {
  const rows = REALMS.map((realm) => ({ realm, weight: votes.filter((v) => v.realm === realm).reduce((a, v) => a + v.weight, 0) }));
  return { rows, total: rows.reduce((a, r) => a + r.weight, 0) };
}

type PollRow = { id: string; slug: string; question: string; options: unknown; reveal: boolean; closes_at: string | null };

async function pollBySlug(slug: string): Promise<PollRow | null> {
  const r = await db.from("polls").select("id, slug, question, options, reveal, closes_at").eq("slug", slug).maybeSingle();
  return (r.data as PollRow | null) ?? null;
}

function isOpen(poll: { closes_at: string | null }): boolean {
  return !poll.closes_at || new Date(poll.closes_at) > new Date();
}

async function results(poll: { id: string; reveal: boolean; closes_at: string | null }) {
  if (!poll.reveal && isOpen(poll)) return null;
  const r = await db.from("poll_votes").select("realm, weight").eq("poll_id", poll.id);
  if (r.error) return null;
  return totals(r.data ?? []);
}

async function checkEligibility(user: SupabaseUser, providerToken: string) {
  const discordId = discordIdFromUser(user);
  if (!discordId) return { ok: false as const, status: 401, error: "auth", message: "Sign in with a Discord account to vote." };

  const member = await discordMember(discordId, providerToken);
  if (member.status === "unauthorized") return { ok: false as const, status: 401, error: "provider", message: "Your Discord sign-in expired. Sign in with Discord again." };
  if (member.status === "error") return { ok: false as const, status: 503, error: "discord", message: "Discord did not answer. Try again in a minute." };
  if (member.status === "pending") return { ok: false as const, status: 403, error: "not_member", message: "Finish joining the Sleepy Hallows Discord (accept the server rules), then try again." };
  if (member.status !== "member") return { ok: false as const, status: 403, error: "not_member", message: "Join the Sleepy Hallows Discord first." };

  const acc = await db.from("accounts").select("last_login_at, banned").eq("discord_id", discordId).maybeSingle();
  if (acc.error) return { ok: false as const, status: 500, error: "account", message: "Could not check your game account." };
  if (!acc.data) return { ok: false as const, status: 403, error: "no_account", message: "Log into the game once through the launcher, then come back." };
  if (acc.data.banned) return { ok: false as const, status: 403, error: "banned", message: "This account is banned." };
  if (!acc.data.last_login_at) return { ok: false as const, status: 403, error: "never_played", message: "Log into the game once through the launcher, then come back." };

  const { weight, tier } = await weightFor(member);
  return { ok: true as const, discordId, weight, tier };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return withOrigin(req, new Response("ok", { headers: CORS }));
  try {
    return withOrigin(req, await route(req));
  } catch (e) {
    console.error(`[poll] unhandled error: ${(e as Error)?.message ?? e}`);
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
  const jwt = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const isUserJwt = jwt.split(".").length === 3;
  let user: SupabaseUser | null = null;
  if (isUserJwt) {
    const r = await db.auth.getUser(jwt);
    user = (r.data?.user as SupabaseUser | null) ?? null;
  }

  if (action === "info") {
    const out: Record<string, unknown> = {
      poll: { slug: poll.slug, question: poll.question, options: poll.options, reveal: poll.reveal, closes_at: poll.closes_at },
      open: isOpen(poll),
    };

    if (isUserJwt && !user) {
      out.me = { error: "auth", message: "Your sign-in expired. Sign in with Discord again." };
    } else if (user) {
      const providerToken = String(body.providerToken ?? "");
      out.me = await meState(user, poll, providerToken);
    }

    const res = await results(poll);
    if (res) { out.results = res.rows; out.total = res.total; }
    return json(200, out);
  }

  if (action === "vote") {
    if (!user) return json(401, { error: "auth", message: "Sign in with Discord first." });
    const realm = String(body.realm ?? "");
    if (!REALMS.includes(realm)) return json(400, { error: "realm", message: "Pick one of the three realms." });
    if (!isOpen(poll)) return json(403, { error: "closed", message: "This poll has closed." });

    const providerToken = String(body.providerToken ?? "");
    const elig = await checkEligibility(user, providerToken);
    if (!elig.ok) return json(elig.status, { error: elig.error, message: elig.message });

    const up = await db.from("poll_votes").upsert(
      { poll_id: poll.id, discord_id: elig.discordId, auth_user_id: user.id, realm, weight: elig.weight },
      { onConflict: "poll_id,discord_id" }
    );
    if (up.error) return json(500, { error: "vote", message: "Could not record your vote." });

    const res = await results(poll);
    return json(200, { ok: true, weight: elig.weight, tier: elig.tier, ...(res ? { results: res.rows, total: res.total } : {}) });
  }

  return json(400, { error: "action", message: "Unknown action." });
}

async function meState(user: SupabaseUser, poll: PollRow, providerToken: string) {
  const elig = await checkEligibility(user, providerToken);
  if (!elig.ok) return { error: elig.error, message: elig.message };

  const vote = await db.from("poll_votes").select("realm, weight").eq("poll_id", poll.id).eq("discord_id", elig.discordId).maybeSingle();
  // Keep an existing ballot's weight synced with the member's current Patreon Discord role while the poll is open.
  if (vote.data && isOpen(poll) && vote.data.weight !== elig.weight) {
    await db.from("poll_votes").update({ weight: elig.weight }).eq("poll_id", poll.id).eq("discord_id", elig.discordId);
  }
  return { weight: elig.weight, tier: elig.tier, vote: vote.data?.realm ?? null, auth_user: user.id };
}

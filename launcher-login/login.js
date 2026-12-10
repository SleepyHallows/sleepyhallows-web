// Sleepy Hallows launcher sign-in, step 1 (moved out of launcher-login/index.html on 2026-11-19 for a strict
// Content-Security-Policy). Supabase's client is the self-hosted copy /vendor/supabase-js-2.47.10/supabase.js
// (npm @supabase/supabase-js 2.47.10, tarball checked against the registry's sha512), loaded before this module.
const SUPABASE_URL = "https://cltsqinfyjdxlfdxhuts.supabase.co";
const SUPABASE_KEY = "sb_publishable_mDRR86y-GXMsXDm64TvKaw_7OxXytaN";
const FN = SUPABASE_URL + "/functions/v1/launcher";
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce", persistSession: true } });

const $ = (id) => document.getElementById(id);
const session = new URLSearchParams(location.search).get("session");
if (session) try { sessionStorage.setItem("sh_session", session); } catch {}

// every message is plain text (no HTML), so nothing from a URL or an error can become page markup
function say(text, cls = "bad") {
  const span = document.createElement("span");
  span.className = cls;
  span.textContent = text;
  $("msg").replaceChildren(span);
}

async function call(route, body, token) {
  const headers = { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + (token || SUPABASE_KEY) };
  const r = await fetch(FN + "/" + route, { method: "POST", headers, body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}

async function showCode() {
  if (!session) { say("No sign-in code. Open this page from the launcher."); return; }
  const r = await call("session", { sessionId: session });
  if (r.ok && r.data.userCode) {
    $("code").textContent = r.data.userCode;
    if (r.data.status === "pending") $("login").disabled = false;
    else say("This sign-in has already been used or expired. Start again from the launcher.");
  } else {
    say("This sign-in link is not valid. Press Log in with Discord in the launcher again.");
  }
}

$("login").addEventListener("click", async () => {
  $("login").disabled = true;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: { scopes: "identify guilds.members.read", redirectTo: location.origin + "/launcher-login/done" },
  });
  if (error) { say("Could not start Discord sign-in: " + error.message); $("login").disabled = false; }
});

showCode().catch(() => say("Could not reach the Sleepy Hallows sign-in service. Check your connection and try again."));
